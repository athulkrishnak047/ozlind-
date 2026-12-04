import { rejectCrossSiteRequest } from "@/lib/http/origin";
import type { ModelMessage } from "ai";
import { createRequestId, hasJsonContentType, jsonFailure } from "@/lib/http";
import { consumeAiRateLimit, getRequestClientKey } from "@/lib/ai/access";
import {
  MAX_CHAT_BODY_BYTES,
  parseChatRequest,
  PayloadTooLargeError,
  readBoundedRequestBody
} from "@/lib/ai/contracts";
import { runOzlindEngine, type OzlindEngineEvent } from "@/lib/ai/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const encoder = new TextEncoder();

function sendEvent(
  controller: ReadableStreamDefaultController<Uint8Array>,
  name: string,
  data: Record<string, unknown>
) {
  controller.enqueue(encoder.encode(`event: ${name}\ndata: ${JSON.stringify(data)}\n\n`));
}

function toPublicEvent(event: OzlindEngineEvent): { name: string; data: Record<string, unknown> } {
  switch (event.type) {
    case "start":
      return {
        name: "start",
        data: {
          provider: event.provider,
          model: event.model,
          fallback: event.fallback,
          timeToFirstTokenMs: event.timeToFirstTokenMs
        }
      };
    case "delta":
      return { name: "delta", data: { text: event.text } };
    case "done":
      return { name: "done", data: { durationMs: event.durationMs, usage: event.usage } };
    case "error":
      return {
        name: "error",
        data: {
          code: event.code,
          message: event.message,
          ...(event.durationMs === undefined ? {} : { durationMs: event.durationMs })
        }
      };
  }
}

export async function POST(request: Request): Promise<Response> {
  const crossSiteRejection = rejectCrossSiteRequest(request);
  if (crossSiteRejection) return crossSiteRejection;

  let rateLimitAllowed: boolean;
  try {
    rateLimitAllowed = await consumeAiRateLimit(getRequestClientKey(request));
  } catch {
    return jsonFailure(
      "RATE_LIMIT_UNAVAILABLE",
      "Shared request protection is temporarily unavailable. Please try again later.",
      503
    );
  }
  if (!rateLimitAllowed) {
    const response = jsonFailure("RATE_LIMITED", "Too many requests. Please wait and try again.", 429);
    response.headers.set("Retry-After", "60");
    return response;
  }

  if (!hasJsonContentType(request)) {
    return jsonFailure("INVALID_CONTENT_TYPE", "Send the request as application/json.", 415);
  }

  const declaredLength = Number(request.headers.get("content-length") || 0);
  if (declaredLength > MAX_CHAT_BODY_BYTES) {
    return jsonFailure("PAYLOAD_TOO_LARGE", "The request is too large.", 413);
  }

  let rawBody: string;
  try {
    rawBody = await readBoundedRequestBody(request);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return jsonFailure("PAYLOAD_TOO_LARGE", "The request is too large.", 413);
    }
    return jsonFailure("INVALID_REQUEST", "The request body could not be read.", 400);
  }

  const parsed = parseChatRequest(rawBody);
  if (!parsed.ok) {
    const status = parsed.code === "PAYLOAD_TOO_LARGE" ? 413 : 400;
    return jsonFailure(parsed.code, parsed.message, status);
  }

  if (!process.env.GEMINI_API_KEY?.trim() && !process.env.GROQ_API_KEY?.trim()) {
    return jsonFailure("PROVIDERS_NOT_CONFIGURED", "Neither Gemini nor Groq is configured for this service.", 503);
  }

  const messages: ModelMessage[] = parsed.messages.map(({ role, content }) => ({ role, content }));
  const requestId = createRequestId();
  const streamAbort = new AbortController();
  const signal = AbortSignal.any([request.signal, streamAbort.signal]);

  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      void (async () => {
        try {
          for await (const engineEvent of runOzlindEngine({
            messages,
            preferredProvider: parsed.preferredProvider,
            workspaceContext: parsed.workspaceContext,
            signal
          })) {
            if (signal.aborted) break;
            const mapped = toPublicEvent(engineEvent);
            sendEvent(controller, mapped.name, { requestId, ...mapped.data });
          }
        } catch {
          if (!signal.aborted) {
            sendEvent(controller, "error", {
              requestId,
              code: "INTERNAL_STREAM_ERROR",
              message: "The response could not be completed. Please retry."
            });
          }
        } finally {
          if (!signal.aborted) controller.close();
        }
      })();
    },
    cancel() {
      streamAbort.abort();
    }
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
      "X-Content-Type-Options": "nosniff",
      "X-Request-Id": requestId
    }
  });
}

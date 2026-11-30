import { jsonFailure, jsonSuccess } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Configuration readiness only. This deliberately does not make billable
 * upstream provider calls or reveal environment values.
 */
export function GET(): Response {
  const hasProvider = Boolean(process.env.ANTHROPIC_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || process.env.GROQ_API_KEY?.trim());
  if (!hasProvider) {
    return jsonFailure("NOT_READY", "No AI provider is configured for this deployment.", 503);
  }

  return jsonSuccess({ service: "ozlind", status: "ready" });
}

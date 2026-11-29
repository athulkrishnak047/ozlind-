# API contract baseline

## Standard JSON success envelope

Non-AI JSON endpoints use:

```json
{
  "ok": true,
  "data": {},
  "requestId": "uuid"
}
```

## Standard JSON failure envelope

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_REQUEST",
    "message": "The request is invalid."
  },
  "requestId": "uuid"
}
```

All JSON responses include `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and an `X-Request-Id` header. AI routes that predate the envelope keep their established direct payload shape for frontend compatibility; they include `requestId` as an additive top-level field and in the response header.

## Liveness and readiness

- `GET /api/health` is a lightweight liveness check. It does not call external services.
- `GET /api/ready` checks whether at least one AI provider credential is configured. It does not validate the secret or make a billable upstream request; it is configuration readiness, not a provider-health guarantee.

## Streaming AI contract

`POST /api/chat` is an anonymous public Server-Sent Events endpoint. It requires `Content-Type: application/json`, accepts a constrained provider preference plus user/assistant messages, and emits `start`, `delta`, `done`, and `error` events. Every event includes the request ID. Request limits, model defaults, failover behavior, and abuse controls are documented in [AI orchestration](../ai/orchestration.md).

No visitor-supplied owner or provider bearer token is required. Provider credentials remain server-side. The current bounded in-memory sliding-window limiter is per serverless instance and is not a global quota.

## Other public AI routes

- `POST /api/research`: requires JSON; bounded chat-shaped request; performs live web research using Gemini Google Search grounding with Groq Compound fallback.
- `POST /api/transcribe`: multipart audio upload; accepts bounded supported audio types and returns a transcript using Groq Whisper. The provider call is cancellable and has a request timeout.
- `POST /api/vision`: multipart PDF, image, or short-video analysis through Gemini; validates MIME type and file signature and enforces a 10 MB file limit.

Successful research, transcription and vision JSON responses retain their direct payload fields and include a top-level `requestId`. All routes validate input, limit expensive work, normalize public errors, and keep provider credentials server-side.

## Rules

- Use stable machine-readable error codes.
- Do not return stack traces, raw provider errors, secrets, or internal implementation details.
- Include a request ID on API responses.
- Use `Cache-Control: no-store` unless a route has an explicit, reviewed caching policy.
- Validate request bodies, query parameters, uploads, and external responses at trust boundaries.
- Treat prompts, attachments, retrieved web pages, citations, and model/tool outputs as untrusted data. Prompt text is not authorization.
- Do not expose privileged backend tools until server-side authorization, explicit allowlists, approval gates for side effects, output limits, and adversarial tests exist.
- Document authentication and authorization requirements for every route. Current routes are intentionally anonymous and public.
- Set explicit payload, timeout, output, and abuse limits before accepting expensive work.
- The current in-memory rate limiter is best-effort per instance only. It must not be described as an atomic shared/global quota.
- On Vercel, use the platform-normalized `x-real-ip` value; other hosting environments must configure an equivalent trusted-proxy boundary. Never trust arbitrary user-supplied forwarded IP lists.
- Cross-origin browser access must follow an explicit CORS allowlist; do not enable wildcard origins by default.

# AI orchestration

**Status:** Public beta using only Gemini and Groq server-side credentials, with best-effort in-memory rate limiting.  
**Runtime:** Node.js Route Handler on Vercel.

## Components

- Vercel AI SDK provides a provider-neutral streaming interface.
- `src/lib/ai/engine.ts` owns system policy, per-provider timeout, output budget, lifecycle events and pre-first-token fallback.
- Google Gemini uses `@ai-sdk/google`; Groq uses `@ai-sdk/groq`.
- OpenAI and Anthropic/Claude are not configured or supported as providers in Ozlind.
- Provider selection and model IDs are server-side configuration; clients cannot submit arbitrary model names.
- Gemini and Groq API keys remain server-side. Never expose them through `NEXT_PUBLIC_*`.

## Providers and defaults

| Provider | Default model | Environment override | Credential |
| --- | --- | --- | --- |
| Gemini | `gemini-3.8-flash` | `GEMINI_MODEL` | `GEMINI_API_KEY` |
| Groq | `openai/gpt-oss-120b` | `GROQ_MODEL` | `GROQ_API_KEY` |

Model availability, quotas, pricing, and access policies are controlled by the respective providers and can change.

## Routing

- `auto` tries configured providers in this order: Gemini, then Groq.
- Selecting a provider makes it preferred, not exclusive; the other supported provider may be tried if it fails before producing its first text.
- Once a provider has emitted text, the engine never restarts on another provider, avoiding duplicated or contradictory partial output.
- Live web research remains a separate route and uses Gemini or Groq capabilities.

## Request contract

`POST /api/chat`

Headers:
- `Content-Type: application/json`

Body:
~~~json
{
  "provider": "gemini",
  "messages": [{ "role": "user", "content": "Hello, Ozlind" }]
}
~~~

- `provider` is optional: `auto`, `gemini`, or `groq`. Other provider identifiers are rejected.
- Only user and assistant messages are accepted. The final message must be from the user.
- Maximum 20 messages, 8,000 characters per message, 24,000 total characters, and 48 KiB request body.
- The endpoint streams Server-Sent Events: `start`, `delta`, `done`, or `error`.
- First provider to emit text wins. If a provider fails before its first text chunk, the next configured provider is attempted.

## Safety and operational controls

- A bounded in-memory sliding window limits each observed client key to 8 requests per minute per running server instance.
- Serverless instances do not share memory; this is best-effort abuse protection, not a global or account-level quota.
- Request bodies and output are bounded. No external tools are exposed to the standard chat model in this phase.
- Each provider attempt has a 25-second timeout; the route has a 60-second maximum duration.
- Provider SDK retries are disabled inside an attempt so the engine can apply its explicit fallback policy.
- Client disconnects abort the active provider request.
- Raw upstream errors, provider credentials, prompts, and completions are not intentionally written to logs.

## Deployment configuration

Configure at least one of these keys in Vercel Project Settings → Environment Variables:
- `GEMINI_API_KEY`
- `GROQ_API_KEY`

Optional model overrides:
- `GEMINI_MODEL`
- `GROQ_MODEL`

Supabase configuration remains separate and is used for authentication and data storage, not AI inference. A successful build does not prove credentials, provider access, model availability, or quotas are valid; verify with controlled live requests.

## Current limitations

The endpoint is public and anonymous. The in-memory IP limit is not per-account quota, identity, billing, or a guarantee against distributed abuse. Browser-local chat history is not synced or backed up for guests. Full tool execution, sandboxed code, durable agents, realtime two-way voice, image generation, plugin integrations, billing, teams and enterprise controls remain separate roadmap work. PDF, image and short-video analysis is currently routed through Gemini.

# Ozlind

Ozlind is a public, provider-independent AI workspace designed to grow into a reliable multimodal AI platform. Its engineering priorities are correctness, user trust, security, low latency, operational clarity, and measured evolution.

## Current product status

Ozlind is an original AI workspace. It is not a ChatGPT rebrand and does not claim full feature parity.

Implemented in the current application:
- Chat-first Next.js workspace with responsive desktop/mobile navigation, theme settings, command palette, conversation search, and message actions.
- Streaming Gemini and Groq text chat, user provider preference, bounded generation, cancellation, and pre-first-token fallback.
- Live web research with provider fallback and source links.
- Gemini-powered understanding of supported PDFs, images, and short videos (10 MB upload limit).
- Browser microphone recording and Groq Whisper speech-to-text. This is voice input, not real-time two-way voice.
- Guest conversation history stored locally in the browser.
- Supabase email/password signup, sign-in, account recovery, profile storage, and per-user cloud conversation sync for authenticated users.
- Supabase row-level security for profile, conversation, and message ownership.
- Account-owned Projects with scoped instructions, up to four bounded text/source knowledge files, and project-specific conversation context.
- Explicitly opt-in personal memory with inspect/edit/delete controls; no automatic memory extraction.
- Saved editable Artifacts for documents, code, tables, and diagrams, with preview and Markdown export.
- Lint, strict TypeScript, Vitest, and production-build checks in GitHub Actions.

Not yet implemented or not yet release-verified:
- Automatic memory extraction/provenance, project sharing/collaboration, and large binary project knowledge storage.
- Image generation and editing.
- Real-time bidirectional voice, playback, interruption, and reconnect.
- General tool registry, permission grants, approval flows, sandboxed code execution, and durable agents.
- Plugin/integration marketplace, developer API, billing, teams, and enterprise controls.
- Globally shared quotas, complete observability/SLOs, and full device/browser accessibility verification.

A capability is not considered production-ready solely because code exists or CI passes. Live provider credentials, quota behavior, privacy/legal approval, operational controls, and real-device journeys need separate verification.

## Technology foundation

- Next.js App Router, React, and strict TypeScript
- Node.js 26 runtime
- Vercel Functions and Git-based deployments
- Vercel AI SDK adapters for Gemini and Groq only
- Vitest unit and contract tests
- No Redis or external rate-limit database in the current phase

## Local development

Requirements: Node.js 26 and npm.

~~~bash
npm install
cp .env.example .env.local
npm run dev
~~~

Configure either GEMINI_API_KEY or GROQ_API_KEY locally to enable AI responses. No OpenAI or Anthropic API keys are used or required. Provider credentials must remain server-side and must never use `NEXT_PUBLIC_` prefixes.

## Production configuration

In Vercel Project Settings → Environment Variables, configure at least one:
- `GEMINI_API_KEY`
- `GROQ_API_KEY`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Optional model overrides:
- `GEMINI_MODEL`
- `GROQ_MODEL`

Apply secrets to the intended environments and redeploy. A configured key does not guarantee provider availability, quota, or free-tier access.

## Quality checks

~~~bash
npm run lint
npm run typecheck
npm run test
npm run build
~~~

Or run all checks in sequence with `npm run verify`.

## Product experience

The public landing page is in `src/components/landing-page.tsx`; the chat workspace is served at `/workspace`. The workspace supports streamed Gemini/Groq responses, provider preference, stop generation, message actions, live research, voice-to-text, and attachments. Guests keep browser-local history; authenticated users can sync conversations through Supabase.

## Product and release quality

Ozlind is developed as one product: the interface, AI runtime, security boundaries, accessibility, performance, operations and user disclosures must evolve together. Preserve the existing workspace and brand while improving the product through tested, reviewable changes.

The current priority is public-beta hardening. Main now includes account-owned Projects, manually curated opt-in Memory, and editable Artifacts. These capabilities passed the main-branch quality workflow, but the latest production deployment has not yet been created because the Vercel project reached its daily deployment limit. Global quotas, billing, fully capable tool/agent execution, and several advanced Claude-class workflows remain unimplemented.

Set `NEXT_PUBLIC_SITE_URL` to the canonical HTTPS origin before production launch so metadata, robots.txt and sitemap.xml use the correct domain. The workspace, settings, login, Projects, Memory, and Artifacts are intentionally excluded from search indexing.

Start with the [UI/UX documentation index](docs/product/ui-ux-index.md).

## Brand assets and legal documents

- [Brand guidelines](docs/brand/BRAND-GUIDELINES.md)
- [Brand and UI asset inventory](docs/assets/ASSET-INVENTORY.md)
- [Standalone Ozlind symbol](public/brand/ozlind-symbol.svg)
- [Horizontal Ozlind logo](public/brand/ozlind-logo.svg)
- [Light-theme logo](public/brand/ozlind-logo-light.svg)
- [Dark-theme logo](public/brand/ozlind-logo-dark.svg)
- [UI SVG symbol library](public/icons/ozlind-ui.svg)
- [Legal documents index — drafts only](docs/legal/README.md)
- [Terms of Service draft](docs/legal/TERMS-OF-SERVICE.md)
- [Privacy Policy draft](docs/legal/PRIVACY-POLICY.md)
- [Acceptable Use Policy draft](docs/legal/ACCEPTABLE-USE-POLICY.md)
- [Third-party services disclosure](docs/legal/THIRD-PARTY-SERVICES.md)
- [Cookie and local storage notice](docs/legal/COOKIE-AND-LOCAL-STORAGE-NOTICE.md)
- [Copyright and IP notice](docs/legal/COPYRIGHT-AND-IP.md)
- [Support and complaints process](docs/legal/COMPLAINTS-AND-SUPPORT.md)
- [Legal launch checklist](docs/legal/LEGAL-LAUNCH-CHECKLIST.md)

Legal files are working drafts, not approved policies or legal advice. Replace placeholders, verify production data handling and provider contracts, and obtain qualified legal review before publishing.

## AI core

- `POST /api/chat`: bounded JSON input and Server-Sent Events output.
- `POST /api/research`: grounded web research with provider fallback and normalized citations.
- `POST /api/transcribe`: bounded audio upload and speech-to-text.
- `POST /api/vision`: bounded PDF, image, and short-video analysis through Gemini.
- `GET /api/health`: lightweight liveness response.
- `GET /api/ready`: configuration readiness check; it does not make billable provider calls.

Provider keys and model IDs remain server-side. See [AI orchestration](docs/ai/orchestration.md) for contracts, limits, fallback behavior, and deployment configuration. See the [AI transparency standard](docs/ai/AI-TRANSPARENCY.md) for product disclosure requirements.

## Security and scaling posture

- AI generation endpoints are publicly callable with bounded inputs and best-effort abuse controls; account and cloud-data access uses Supabase Auth and row-level security.
- A bounded in-memory sliding window provides best-effort per-instance abuse protection using Vercel's normalized client-IP header. Vercel serverless instances do not share memory, so this is not a global quota or a guarantee against distributed abuse.
- Chat and research require JSON content types; successful JSON AI responses include a request ID in the body and response header. Chat SSE includes the same request ID in each lifecycle event.
- Speech transcription is bounded by upload size and an explicit cancellation/timeout budget.
- Request bodies, audio size, provider timeouts, and output tokens are bounded.
- Supabase is used for authenticated profiles and cloud conversation/message storage. Guest history remains browser-local.
- Provider secrets remain server-side. Do not expose them in client bundles or logs.
- External websites calling Ozlind APIs cross-origin require an explicit CORS policy; public browser access alone does not imply unrestricted cross-origin API access.

Automatic memory extraction, project sharing/collaboration, large binary knowledge storage, image generation, in-chat tool execution, sandboxed code, durable agents, real-time two-way voice, public API keys, and billing require dedicated privacy, tenancy, safety, cost, and lifecycle designs before release. Manually curated memory is opt-in; project and artifact data is account-scoped. Basic PDF, image, and short-video analysis is already available through `/api/vision`.

## Product and UI/UX documents

- [UI/UX documentation index](docs/product/ui-ux-index.md)
- [Product blueprint](docs/product/ozlind-product-blueprint.md)
- [Design system](docs/product/design-system.md)
- [Information architecture](docs/product/information-architecture.md)
- [Screen specifications](docs/product/screen-specifications.md)
- [Interaction specifications](docs/product/interaction-specifications.md)
- [Reusable component catalog](docs/product/component-catalog.md)
- [Responsive behavior](docs/product/responsive-behavior.md)
- [Accessibility specification](docs/product/accessibility-specification.md)
- [Content and microcopy](docs/product/content-and-microcopy.md)
- [Performance and low-data UX](docs/product/performance-and-low-data.md)
- [Chat experience](docs/product/chat-experience.md)
- [UI benchmark](docs/product/ui-benchmark.md)
- [Platform roadmap](docs/product/platform-roadmap.md)
- [Verified release status](docs/product/release-status.md)
- [Launch readiness checklist](docs/product/launch-readiness-checklist.md)

## Engineering and operations documents

- [Frontend architecture](docs/engineering/frontend-architecture.md)
- [System architecture](docs/architecture/system-overview.md)
- [API contract](docs/architecture/api-contract.md)
- [AI orchestration](docs/ai/orchestration.md)
- [AI transparency standard](docs/ai/AI-TRANSPARENCY.md)
- [Threat model](docs/security/threat-model.md)
- [Support and incident playbook](docs/operations/SUPPORT-AND-INCIDENT-PLAYBOOK.md)
- [Support communication templates](docs/operations/COMMUNICATION-TEMPLATES.md)
- [Help Center FAQ draft](docs/support/HELP-CENTER-FAQ.md)
- [Definition of done](docs/engineering/definition-of-done.md)
- [Security policy](SECURITY.md)

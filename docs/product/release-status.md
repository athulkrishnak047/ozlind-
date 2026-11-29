# Ozlind release status

**Reviewed:** 2026-11-29  
**Branch under review:** `release/public-readiness-hardening`  
**Base commit:** `b220046be32e6e17e04bfce4444902d9f9e0edb7`  
**Production deployment:** Not independently verified in this review  
**Status:** Public-beta hardening in progress — not approved for general public launch

This file separates repository implementation from deployment evidence and roadmap intent. A feature is not complete merely because its UI is visible or its API route exists. A successful CI build is not proof that live provider credentials, production limits, privacy disclosures or legal obligations are ready.

## Verified in the repository before this hardening branch

| Area | Current state | Boundary |
|---|---|---|
| Responsive workspace | Implemented | Existing Next.js workspace and mobile chat interface are preserved |
| Landing and settings | Implemented | Profile and preferences are browser-local |
| Text chat | Implemented | Streaming Gemini/Groq adapters; provider preference; pre-first-token fallback |
| Conversation history | Implemented | Browser-local only; no account sync |
| Live research | Implemented | Gemini Google Search grounding and Groq Compound fallback |
| File understanding | Implemented | Gemini route supports selected PDF, image and short-video formats with a 10 MB file limit |
| Voice input | Implemented | Browser microphone capture and Groq Whisper speech-to-text; not real-time two-way voice |
| Input and abuse limits | Partial | Bounded requests/uploads, timeouts and best-effort per-instance in-memory rate limiting |
| CI quality checks | Implemented | GitHub Actions lint, typecheck, test and production build |
| Full release verification | Not evidenced here | Must run on the consolidated pull request and target production deployment |

## Improvements included in this hardening pass

- Move model orchestration out of the chat Route Handler into a separately testable Ozlind engine.
- Keep fallback strictly before the first output token and normalize interruption errors.
- Disable hidden provider retries within an engine attempt and preserve bounded timeouts/cancellation.
- Validate JSON content types at chat and research boundaries.
- Use the Vercel-normalized client-IP header and reject malformed values before rate-limit keying.
- Add request IDs and no-store/security headers to direct success payloads without breaking existing frontend response fields.
- Add a non-billable configuration-readiness endpoint alongside liveness.
- Correct the Permissions-Policy so same-origin microphone access works for the shipped voice-input feature.
- Make canonical metadata, robots and sitemap use a configurable site origin; add social preview images and keep workspace/settings out of search indexing.

## Not implemented yet

These remain roadmap items, not shipped features:

- User authentication, account recovery, sessions, server-side conversation persistence and cross-device sync
- Durable, opt-in personal memory with inspect/edit/delete and provenance
- Projects with scoped instructions, files and project memory
- Editable Artifacts for documents, code, tables, charts and diagrams
- Real-time bidirectional voice, playback, interruption and reconnect
- General typed tool registry, permission grants, approvals and audit trail
- Sandboxed code execution and repository-writing agent
- Durable agent runs, checkpoints, background tasks and multi-agent orchestration
- Plugin/integration connections and revocation
- Public developer API, scoped API keys, developer console and usage reporting
- Billing, teams, shared workspaces and enterprise administration
- Production-grade distributed quotas, concurrency controls, SLO monitoring and alerting
- Full localization and polished Malayalam/English experience

## Remaining release gates

1. **Reproducible installs:** commit and verify a lockfile, then use `npm ci` in CI. This repository snapshot had no npm lockfile.
2. **Live provider verification:** configure at least one provider key server-side in Vercel, verify chat/research/vision/transcription separately, and review provider quotas, model availability and spend limits.
3. **Global abuse protection:** decide whether the expected public traffic warrants shared quotas, edge controls, concurrency caps and spend alerts. The current in-memory limiter is not global.
4. **Privacy and legal:** reconcile the draft policies with actual provider data flows, retention and launch markets; obtain qualified legal/privacy review and publish only approved policies.
5. **Operations:** configure monitoring, alert routing, incident ownership, backup/recovery and rollback procedures.
6. **Accessibility and browser QA:** complete keyboard, screen-reader, contrast, 200% zoom, reduced-motion, mobile-device and cross-browser verification.
7. **Production identity and data:** before accounts or cloud history, select and provision identity/database services and approve tenant isolation, retention, export and deletion behavior.
8. **Canonical domain:** configure `NEXT_PUBLIC_SITE_URL` to the verified production HTTPS origin and check canonical metadata, social cards, robots and sitemap.
9. **Security review:** run dependency/secret scanning and adversarial tests for hostile research pages, uploads and AI output; confirm deployment headers and CORS policy.

## Go / no-go

Do not announce general public launch until critical security and privacy issues are resolved, public policies are approved, real provider configuration and limits are verified, a canonical domain is set, core journeys pass production smoke tests, and operational ownership/rollback are in place. A pull request passing CI is necessary but not sufficient.

## Verification record

- Repository code, existing API routes, deployment configuration and open branches were inspected before changes.
- The pull-request head is `eb4c53fb4b56babe8f545cc1efb1054d0fabd6e2`, based on the latest inspected `main` commit `b220046be32e6e17e04bfce4444902d9f9e0edb7`.
- GitHub Actions run `46244844583` completed successfully for the current head: lint, strict typecheck, Vitest suite and production build.
- Vercel preview deployment `dpl_3ARdSX1PBjkNs3zpLvgj8g6oCKMK` is READY for the current head: [preview](https://ozlind-46ayhk5u8-ozlind-enterprise.vercel.app).
- Preview smoke checks returned HTTP 200 for `/`, `/workspace`, `/settings`, `/api/health`, `/opengraph-image`, `/twitter-image`, `/robots.txt` and `/sitemap.xml`.
- The health response includes the expected no-store, nosniff, request-ID and security headers. The `Permissions-Policy` permits same-origin microphone access.
- `/api/ready` correctly returned `NOT_READY` on Preview: the Vercel project lists the Gemini and Groq secret variables for Production only, not Preview. Their values were not decrypted, and live upstream provider authentication, quota and spend behavior were not tested.
- The temporary preview canonical metadata falls back to the repository's existing Vercel production alias. Set `NEXT_PUBLIC_SITE_URL` to the verified canonical HTTPS domain before general release.
- The current preview was smoke-tested at route level; this is not a complete keyboard, screen-reader, contrast, zoom, reduced-motion or cross-browser audit.
- Production deployment, live provider behavior, legal approval and operational ownership/rollback have not been independently verified. This pull request is not a public-launch approval.

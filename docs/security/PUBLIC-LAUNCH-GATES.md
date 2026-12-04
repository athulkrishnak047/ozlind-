# Public launch security gates

This checklist separates code changes from account/operator tasks that cannot safely be guessed or completed from source code alone.

## Required before enabling public AI traffic

- [ ] Create an Upstash Redis database and add UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to Vercel Production, Preview and Development.
- [ ] Redeploy and verify the AI endpoints return a controlled 503 when shared rate limiting is absent, 429 after the configured request threshold, and normal responses below the threshold.
- [ ] Configure provider spend limits/alerts and monitor provider quotas. Rate limiting is not a substitute for budget alerts.
- [ ] Confirm Vercel's x-real-ip header is present and valid in production. Do not trust arbitrary x-forwarded-for values.
- [ ] Review CSP report-only violations from real browser sessions; tighten directives and enforce only after compatibility tests.
- [ ] Verify same-origin checks against the live deployment and test browser upload/microphone flows.

## Legal and privacy publication blockers

- [ ] Confirm the legal operator's full name, address and support/privacy contact.
- [ ] Inventory actual request payloads, Vercel logs, provider retention/training settings, browser storage, cookies, analytics, file processing and deletion.
- [ ] Complete effective date, retention schedule, age eligibility and applicable user-rights workflow.
- [ ] Obtain qualified legal review for the jurisdictions in which Ozlind is offered.
- [ ] Publish the approved policy pages and link them from the product. Do not publish the repository draft files as final policy.

## Quality and operations

- [ ] Commit a generated package-lock.json and use npm ci in CI.
- [ ] Add browser E2E coverage for chat streaming/cancel/retry, research, file upload, microphone denial, history, settings, keyboard navigation and responsive layouts.
- [ ] Add privacy-conscious error monitoring with prompts, file contents, tokens and personal data redacted.
- [ ] Measure mobile Core Web Vitals and Indian-region latency on representative low-end devices and networks.
- [ ] If cloud history/auth is launched, test Supabase RLS with at least two independent users and verify account deletion/export behavior.

## Rate limit behavior

The application uses an atomic Redis sliding-window counter when both Upstash variables are configured. In development it falls back to an in-memory limiter for convenience. In production it fails closed with a controlled 503 when shared rate limiting is missing or unavailable. This intentionally prevents a public production deployment from silently relying on per-instance memory.

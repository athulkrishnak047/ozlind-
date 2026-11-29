# Ozlind release status

**Reviewed:** 2026-11-29  
**Production branch:** `main`  
**Current main commit:** `63fce6c6cafccc020da9e167be1f47884d652e3b`  
**Latest production deployment:** READY — `dpl_7LkuBpU27qtTQj6yMB8gtGMX5hus`  
**Production deployment commit:** `e578de242a1210ae5c040e579fa20d335b53351f`  
**Production URL:** https://ozlind-ozlind-enterprise.vercel.app  
**Latest feature release:** PR #22 merged; GitHub Actions quality workflow passed on both the PR head and main merge commit.

This document distinguishes code merged to main, CI evidence, database rollout, and production deployment. They are separate release states.

## Current production baseline

The canonical production alias remains on deployment `dpl_7LkuBpU27qtTQj6yMB8gtGMX5hus`, which is READY for commit `e578de242a1210ae5c040e579fa20d335b53351f`. That deployment does not contain PR #22.

## Merged and CI-verified capabilities

PR #22 — [Add Claude-class Projects, Memory, and Artifacts to Ozlind](https://github.com/athulkrishnak047/ozlind-/pull/22)

- Account-owned Projects with scoped project instructions and up to four bounded text/source knowledge files.
- Project-specific context is associated with each conversation and restored when switching chats.
- Selected project context is passed to standard chat, live research, and multimodal file-analysis requests.
- Manually curated personal Memory with an explicit per-account opt-in switch and inspect/edit/delete controls. No saved notes enter model context while memory is disabled.
- Saved editable Artifacts for documents, code, tables, and diagrams, with editing, preview and Markdown export. Assistant responses can be saved directly as Artifacts.
- Bounded context serialization and prompt-injection boundaries; project files and saved memory are treated as untrusted reference material.
- Responsive navigation, private-route crawler exclusions, and settings links.

### CI evidence

- PR #22 quality workflow run `46286647990` completed successfully: lint, strict TypeScript, Vitest and production build.
- Main merge commit `63fce6c6cafccc020da9e167be1f47884d652e3b` quality workflow run `46286777160` completed successfully: lint, strict TypeScript, Vitest and production build.
- The main branch is therefore code- and CI-verified for this feature increment. This is not a substitute for deployed runtime smoke tests.

### Supabase/security status

- Migrations applied: `claude_workspace_capabilities`, `tighten_workspace_data_api_grants`, and `enforce_project_file_limit`.
- Tables: `projects`, `project_files`, `user_memories`, and `artifacts`; `profiles.memory_enabled` controls personal-memory opt-in.
- RLS is enabled on all new tables. Project-file policies verify parent-project ownership.
- Anonymous/PUBLIC privileges are revoked; authenticated access is limited to SELECT/INSERT/UPDATE/DELETE.
- A database trigger enforces a maximum of four knowledge files per project. Its function is not directly executable by authenticated users.
- Supabase security advisor returned zero security lints after rollout.

### Production deployment blocker

- Vercel has rejected new preview/production deployments with `api-deployments-free-per-day` (more than 100 deployments in the current daily window).
- There is no Vercel deployment record for main commit `63fce6c6cafccc020da9e167be1f47884d652e3b`.
- The previous production deployment remains READY and serves the earlier commit. PR #22 capabilities must not be described as live at the public URL until a deployment for the merged SHA reaches READY and smoke tests pass.

## Remaining feature gaps

- Automatic memory extraction, memory provenance and project sharing/collaboration.
- Larger binary project knowledge, isolated file parsing, malware scanning and retention/export workflows.
- Image generation and editing; real-time bidirectional voice.
- Typed tool registry, permissions, approval checkpoints and audit logs.
- Sandboxed code execution, durable/parallel/scheduled agent runs.
- Connectors/MCP/plugins, developer APIs, user-level quotas, billing, teams and enterprise administration.
- Artifact versions, advanced interactive visuals and collaborative editing.
- Global SLO monitoring, alerting and full real-device/accessibility verification.

## Next production release gates

1. Create a Vercel deployment for main commit `63fce6c6cafccc020da9e167be1f47884d652e3b` after the daily deployment limit clears.
2. Verify the deployment reaches READY and resolves to the canonical production alias.
3. Smoke-test project create/edit/delete, four-file enforcement and project isolation across conversations.
4. Verify Memory disabled/enabled behavior through actual chat, research and multimodal requests.
5. Smoke-test Artifact create/edit/preview/export/delete and save-from-chat.
6. Run authenticated cross-account RLS/IDOR tests for all new tables.
7. Complete retention/export/deletion, privacy/terms, operational monitoring, and accessibility/device checks before broad public launch.

## Go / no-go

Ozlind now has Projects, manually curated opt-in Memory and editable Artifacts merged to main, with green CI and Supabase RLS/least-privilege controls. The current production URL is still on the previous READY deployment because Vercel deployment creation is rate-limited. Do not announce these new screens as live until the new main SHA is deployed and smoke-tested. Ozlind is not a 100% Claude clone: long-running/parallel/scheduled agents, connectors, browser/computer control, broad tool execution, two-way voice, image generation and other platform features remain to be built.

# Roadmap

## Lovable readiness checklist

Scope: non-destructive UI/repository/API wiring only. Preserve the existing UI and the old Node UI rollback path. Keep pending-review modules disabled and sv-deploy-worker inactive. Do not delete old containers or databases, run deployments, prune backups, or change Tavus secrets as part of readiness checks.

- [x] Inspect current client/service contracts and Cloud schema. The current app has local Factory models/registries and private agent_task_runs requests; a read-only schema query found none of core_factory_projects, core_factory_jobs or core_factory_approvals. No Rust Factory API contract or adapter was found in this repository.
- [ ] Complete/verify Rust-aligned Factory API/type contracts and DB-backed queries for core_factory_projects, core_factory_jobs and core_factory_approvals. Blocked on the real API/repository and database source; do not invent fields, create replacement tables or claim alignment from local simulated models. Acceptance: validate actual request/response contracts, query access, pagination, error handling and UI status mapping against the source, then exercise reads without mutating production data.
- [ ] Keep old Node UI rollback-safe when introducing a verified adapter. Blocked on the old Node source and runtime configuration; preserve existing files and behavior meanwhile. Acceptance: document the reversible adapter/configuration switch and check both old and new read paths without deleting either runtime or its data.
- [x] Locate existing module/skills/tools registries in src/lib/boss/modules.ts and existing AYRA agent/status views. These are local foundations, not proof of an integrated SKL/AMA service or CEO → CTO → Developer orchestration.
- [ ] Wire SKL (skills/modules/tools registry) and AMA (AYRA Multi-Agent CEO → CTO → Developer plus Boss/Control status views) across softwarevala.net, ayraai.tech, marketplace.softwarevala.net and marketplace.softra.net. Blocked on source projects, real route/API contracts and approved integration details. Acceptance: map each domain's existing route to its registry/status data, retain review-disabled state, verify role-specific read access and cross-site navigation, and preserve the twelve software pipeline specialists and approval controls.
- [x] Check this project's publication/domain setup. It is unpublished with no connected custom domains; the four requested domain routes are not configured here. Accessible-project searches did not find the requested source; this does not establish whether it exists elsewhere.
- [ ] Verify pending-review modules remain disabled and sv-deploy-worker remains inactive in the real environment. Blocked on source/runtime visibility; no activation or setting change was attempted here. Acceptance: read existing module flags and worker state without toggling them; do not certify external inactivity from this repository alone.

### Numbered status
- #6: local timing checks passed in the preceding request, including seven timing regression tests, desktop/phone Chromium behavior and cover / 50% 18% crop; accurate audible lip sync and live facial animation remain unverified. No new timing change in this readiness-only request.
- #8: blocked on the real Factory approval gate → sv-deploy-engine / GitHub direct-deploy source and environment. Current local approvals are not an end-to-end deployment verification. Worker untouched, external inactivity unverified.
- #9: blocked on Franchise/Reseller demo and backup-system source. AYRA chat, offline download and order updates must be exercised in that demo; lean backup pruning is read-only review, not permission to delete backups. No orders or backups were changed.

## AYRA local timing (#6)
- [x] Local #6 timing: seven regression tests plus desktop/phone Chromium checks passed for queued/start/stop/error/mute cues, late-event protection, cover / 50% 18% crop and reduced motion. Image cues remain approximate; actual audible lip sync is not certified.
- [ ] Tavus test paused until a valid key is entered in the secure connection card. Do not retry or modify secrets.
- [ ] #8: Verify Factory → Control Approval Gate → sv-deploy-engine and GitHub direct deploy, keeping sv-deploy-worker inactive. Blocked on source project/URL: no sv-deploy-engine/worker or direct deploy integration found here; local manufacturing approvals are not a real deployment check.
- [ ] #9: End-to-end Franchise & Reseller demo (AYRA chat, offline download, order update) and lean backup prune review. Blocked on source project/URL: these demo paths and prune system are absent here; manufacturing backup entries are only local records.

- [x] Screens first (asked 23 Dec 2026): the 5 Factory modules and all 45 pages, same look as the old Boss Panel, new module icons
- [ ] Later, when the Boss asks: real agent work (AI brain), sign-in and a shared database (needs Lovable Cloud), real builds, servers and deployments
- [x] Agent roles: one specialist for each of the 12 final software pipeline stages; existing IDs and customized agents preserved. Names chosen provisionally, not supplied by the user.
- [x] Missing features from the brief (asked 25 Dec 2026): memory kinds and versions, task priority, bottlenecks and risks, resource use, server setup, backups
- [x] AYRA panel decision (2 Jan 2027): keep and polish the current panel; replacement brief is not being pursued.
- [x] Phone layout of the 5 module screens (asked 24 Dec 2026): checked at 390x844 on 28 Dec 2026, no changes needed

## Current frontend repair
- [x] Repair confirmed command, release/deploy, memory, report and form defects; 33 regression tests pass.
- [x] Connect existing Agent Browser terminal, files, history and console controls; local file operations, uploads, file/ZIP downloads, version saves and console exercised in the browser.
- [x] Refine existing palette and shared depth without changing layout; desktop and phone screenshots reviewed.
- [x] Verify module pages and repaired flows on desktop and phone: all 45 pages at 1280x1800 and 390x844, 31 tab interactions, AYRA task commands, release resubmission, stale deployment protection, memory edit/delete approval and task CSV ownership.
- [ ] AI Gateway weekly summary from the earlier request: package installed but no summary implementation; outside this frontend-only repair.
- [ ] Full device-specific verification of microphone, native print dialog, drag/reorder and every repeated row action; Chromium checks do not certify those paths or Safari.
- [ ] Preview lazy-loading stalls during repeated full-page reloads: observed pending development lazy-module requests; normal sidebar navigation and focused flow checks pass, but the platform-level cause is not resolved here.

## Approved real agent execution
- [x] Add private Cloud execution requests, immutable task snapshots and server-enforced decisions.
- [x] Connect AYRA and task board to request, approve/reject, run and review AI-written results.
- [x] Verify approval controls in a desktop/phone browser as a temporary test user; confirm a real Gateway request failed without retry and its failure was saved.
- [ ] Verify a successful real AI result and end-to-end result review: blocked by AI Gateway PaymentRequiredError (insufficient credits). No automatic retry.

## Task result summaries
- [x] Add private AI summary drafts for completed/reviewed task results and owner-only confirmation.
- [x] Add generation, draft review, confirm/reject and failure controls to the existing Tasks panel.
- [x] Verify summary rules (48 tests), desktop/phone human confirmation and rejection using clearly labeled fixtures; verify saved decisions and unchanged task status, then remove the fixtures.
- [ ] Verify a successful real AI summary: the live Gateway attempt returned PaymentRequiredError (insufficient credits); no summary was confirmed or automatically retried.

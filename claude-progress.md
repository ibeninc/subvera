# Progress Log

Session log for any coding agent working on this repo (the filename is a convention from the harness templates, not a
Claude Code requirement). Read it at the start of every session; update it before you stop. See `AGENTS.md`.

## Current Verified State

- Repository root: `subvera/` (Next.js 16.4, React 19.3, Tailwind v4, Motion). The app talks to the Subvera backend (`python_projects/subvera`) at `NEXT_PUBLIC_API_URL`.
- Standard startup path: `./init.sh`, then the backend (`venv/bin/python scripts/run_with_fake_ai.py` in `python_projects/subvera`) and `NEXT_PUBLIC_API_URL=http://localhost:5000 npm run dev`
- Standard verification path: `npm run verify` (lint, typecheck, `next build`, `scripts/smoke.sh`), plus each feature's browser steps in `feature_list.json`
- Baseline status: passing as of 2026-11-17 (session 005), run as `SMOKE_PORT=3150 npm run verify` on this machine (see risks)
- Current highest-priority unfinished feature: `landing-001`. The app features `auth-001` to `shell-001` are `unverified` and their verification steps still describe the old sample data: rewrite them against the backend before verifying (see each feature's notes).
- Current blocker: none. Next.js upgraded to 16.4.6 (2026-11-12), so the SecurityFatalError notice is gone.
- Cloudflare: deployed to https://subvera-web.subvera.workers.dev (2026-11-12), built against the API at https://lionfish-app-as748.ondigitalocean.app (redeployed 2026-11-14 and 2026-11-17 with the GSC feedback; `deploy-001`). Cache Components is off because it hangs on Workers.

## Session Log

### Session 001

- Date: 2026-10-19
- Goal: Review the codebase and set up the agent harness from the learn-harness-engineering templates, matching the repo's existing conventions.
- Completed:
  - `AGENTS.md`: harness workflow, verification levels, definition of done, and the codebase conventions (routes, state, UI kit, tokens, product language). The Next.js managed block at the top is untouched.
  - `CLAUDE.md`: imports `AGENTS.md`, adds Claude Code notes (browser verification, frontend-design skill).
  - `init.sh`: `npm ci` only when the lockfile changed, then `npm run verify`. `SKIP_BUILD=1` for a quick lint + typecheck.
  - `scripts/smoke.sh` and npm scripts `typecheck`, `smoke`, `verify`.
  - `feature_list.json`: harness, docs, 10 existing prototype features (`unverified`), 3 backend features (`not_started`).
  - `docs/harness/`: session handoff, clean-state checklist, evaluator rubric, quality document.
  - README route table corrected (it still listed /dashboard, /reports, /documents).
- Verification run: `./init.sh` (full), negative test of `scripts/smoke.sh`.
- Evidence captured: see `harness-001` and `docs-001` in `feature_list.json`.
- Commits: none yet. Changes are uncommitted for review.
- Files or artifacts updated: `AGENTS.md`, `CLAUDE.md`, `README.md`, `package.json`, `init.sh`, `scripts/smoke.sh`, `feature_list.json`, `claude-progress.md`, `docs/harness/*`
- Known risk or unresolved issue: no feature behaviour has been browser-verified yet. The PDF export uses `window.print()`, which blocks browser automation, so that step needs a human or has to be recorded as skipped.
- Next best step: verify `landing-001` in the browser against `npm run dev`, record evidence, then work down the `unverified` list in priority order. Fix only what verification shows is broken, one feature at a time.

### Session 002

- Date: 2026-10-19
- Goal: Apply the client's landing page feedback (7 items) as `landing-003`.
- Completed: copy changes in hero, problem, how it works, the two feature rows and the audience section. Product demo tabs reordered to Review setup, Findings, Export on desktop and phones, with autoplay in the same order. Agreed calls: pill still links to pricing; "~5 min" stat becomes "Minutes"; "takes" fixed to "take"; body sentences end with a full stop, headings don't; "PDF or Word" kept as the client wrote it.
- Verification run: `npm run verify`; browser checks in Chrome at 1440px plus 390px and 360px frames (the Chrome window won't go below 606px).
- Evidence captured: `landing-003` in `feature_list.json`.
- Commits: none. Changes are uncommitted for review.
- Files or artifacts updated: `app/page.tsx`, `components/sections/{Hero,ProblemSolution,HowItWorks,WhoItIsFor,FeatureRow,ProductShot,MobileDemo}.tsx`, `feature_list.json`, `claude-progress.md`
- Known risk or unresolved issue: "Export the findings as PDF or Word" matches Pricing, but the app prototype exports a PDF and a comment sheet, not Word. The non-compliances heading runs to five lines on desktop because it's long. Both are copy decisions for the client.
- Next best step: unchanged. Verify `landing-001` (the rest of the landing page and the demo itself), then work down the `unverified` list.

### Session 003

- Date: 2026-11-10
- Goal: Wire the front end to the Subvera backend, with the backend URL set by an environment variable.
- Completed:
  - `lib/api.ts`: backend client. `NEXT_PUBLIC_API_URL`, token in localStorage/sessionStorage, JSON and multipart requests, authorised downloads that keep the server's file name. The browser calls the API directly because 100 MB uploads can't go through a Vercel function.
  - `components/app/AppContext.tsx`: same `useApp()` shape, now backed by the API: sign-in check, workspace load, project switch, list polling while a review runs, `useReview(id)` (loads and polls one review), every mutation through the API. A loading / failure / no-project gate shows before the workspace is ready.
  - `lib/data.ts`: app types match the backend (numeric ids, ISO dates, `counts`, `exported`, `Failed`); app sample data removed; marketing demo content kept.
  - Screens: sign-in (authentication code field, server errors, SSO button removed), wizard rebuilt on `/api/metadata` (only workbook options, blocked types, inline server errors), progress follows the real job, new failed-review screen, exports from the server, list Failed pill and filter, archive, members, settings.
  - `instant = false` on the app layout and pages (they wait on browser-fetched data; documented Next.js opt-out).
  - `scripts/smoke.sh`: refuses to run when its port is taken (it had silently tested another app on 3100). Narrow harness fix.
  - Backend: `exported` flag on review JSON (+ tests) and `scripts/run_with_fake_ai.py` for cost-free end-to-end checks. Recorded in the backend's own progress log.
  - `.env.example` (tracked via `!.env.example` in `.gitignore`), README, AGENTS.md updated.
- Verification run: browser run in Chrome against the backend with a fake AI provider (see `auth-002` and `backend-001` evidence); 390px frames; `SMOKE_PORT=3150 ./init.sh`; backend `./init.sh` (21 tests, smoke passed).
- Evidence captured: `auth-002`, `backend-001` in `feature_list.json`. A GIF of the sign-in to archive flow was recorded but not exported (export saves to Downloads; ask the owner).
- Commits: none. Changes are uncommitted for review.
- Files or artifacts updated: `lib/api.ts`, `lib/data.ts`, `components/app/{AppContext,AppShell,ui,report}.tsx`, `components/sections/MobileDemo.tsx` (Avatar prop), `app/sign-in/SignInForm.tsx`, `app/(app)/**`, `scripts/smoke.sh`, `.env.example`, `.gitignore`, `README.md`, `AGENTS.md`, `feature_list.json`, `claude-progress.md`, `docs/harness/*`
- Known risk or unresolved issue: ports 3000 and 3100 are used by other local apps (circlesave, circleadmin), so run the dev server on another port (3005 was used) and the smoke test with `SMOKE_PORT`. Next.js security notice (see Current Verified State). Not exercised in the browser: project switcher, removing a member, hand-over, reopen, uploads near 100 MB, a real AI provider. The token lives in browser storage, readable by scripts on the page; an httpOnly cookie would need the API on the same site.
- Next best step: decide on the Next.js security upgrade. Then rewrite the verification steps of `reviews-001` to `shell-001` against the backend and verify them, starting with the paths not exercised this session.

### Session 004 (from the backend session)

- Date: 2026-11-12
- Goal: two-step sign-in, matching the backend change.
- Completed: `app/sign-in/SignInForm.tsx`: step 1 email + password ("Continue"); if the API replies `{otpRequired: true}`, step 2 asks for the 6-digit code ("Use a different account" goes back). If the API returns a token straight away (backend debug mode skips the code), it goes to /reviews. `.env.local` created with `NEXT_PUBLIC_API_URL=http://localhost:5000` (git-ignored).
- Verification run: `npx eslint app/sign-in` and `npm run typecheck` passed. `/sign-in` returns 200 on the dev server. Not clicked through in a browser by an agent; the owner is testing by hand. Full `npm run verify` not run.
- Notes: the dev server needed `.next/dev` cleared once (font module-not-found error), and the Next.js 16.4.0 security notice stopped `npm run dev` twice before it stayed up.

### Session 004, part 2 (from the backend session): super admin Tagging page

- Date: 2026-11-12
- Completed: `app/(app)/admin/tagging/` (page + `TaggingAdmin.tsx`), sidebar "Subvera admin > Tagging" for `me.superadmin`, `Person.superadmin` and `TaggingRelease` / `TaggingFile` / `TaggingOverview` in `lib/data.ts`, `/admin/tagging` in `scripts/smoke.sh`.
- Verification run: `npm run verify` passed (lint, typecheck, build, smoke); browser end-to-end against the backend on Neon: upload, preview, publish, wizard reflects it, roll back, error display, non-super-admin view. Details in the backend's `feature_list.json` (`admin-001`).
- Fixed during the run: toast shown before the refresh finished; doubled spacing on release cards.

### Session 004, part 3 (from the backend session): security upgrade and Cloudflare Workers

- Date: 2026-11-12
- Completed: `next` and `eslint-config-next` 16.4.0 -> 16.4.6, pinned (critical RCE advisories GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr, plus a DoS). `npm audit --omit=dev`: 0 vulnerabilities (7 moderate remain in dev-only lint tooling, no upstream fix). Added `@opennextjs/cloudflare` 1.20.17 and `wrangler` 4.161.0 (dev), `wrangler.jsonc`, `open-next.config.ts`, `preview` / `deploy` / `cf-typegen` scripts, lint/tsc/git ignores for `.open-next` and `.wrangler`. Turned off `cacheComponents` and `partialPrefetching` and removed the `instant = false` exports, because Cache Components hangs every request on Workers.
- Verification run: see `deploy-001` evidence. `npm run verify` passed.
- Known risk: lost Cache Components until OpenNext fixes it (little effect: every app screen already opted out of instant navigation). Not deployed.
- Next best step: deploy once the backend's API URL exists; then rewrite and verify `reviews-001` to `shell-001`.

### Session 005 (from the backend session): GSC v1 feedback

- Date: 2026-11-17
- Goal: the client's v1 feedback on the app screens. The full mapping of comments to changes, with evidence, is in the backend's `docs/client-feedback/gsc-v1.md`.
- Completed:
  - `reviews-005`: wizard steps come from the document type (`scopeStepsFor` / `wizardSteps(info)` in `lib/data.ts`). "Project scope" is now "Project phase", and analysis, termination/ancillary and installation scope are separate steps, shown only when they have options.
  - `reviews-006`: findings page without export buttons or the details box; Comment sheet (Include/Exclude) and Note columns; To review filter; progress bar; Include all remaining; Finish and archive at the bottom, live once everything is decided. New page `/reviews/[id]/archived`. Hand-over is a Reviewer picker under the title.
  - `archive-002`: "Archived reviews", Archived by column and filter, Reviewed column removed; archived review shows who archived it and a Comment sheet panel; ReportPaper marks excluded findings and says "Note:".
  - `team-003`: Project number in settings, shown on the report.
  - Types: `Finding.commentSheet`, `Review.archivedBy`, `Project.number`; context actions `updateFinding(id, fid, {comment?, commentSheet?})` and `includeRemaining`.
- Harness change, made openly: `scripts/smoke.sh` checks the archived page's title as "Archived review" (renamed with the client's wording) and adds `/reviews/r-104/archived`.
- Verification run: `SMOKE_PORT=3150 npm run verify` passed. Chrome run against the backend on a scratch SQLite database with the fake AI. Next allows one dev server per folder and the owner's was running on 3000, so a build with `NEXT_PUBLIC_API_URL=http://localhost:5055` was served on 3055, then rebuilt normally by the final verify. Screenshots are in the backend's `docs/client-feedback/gsc-v1-evidence/`.
- Evidence captured: `reviews-005`, `reviews-006`, `archive-002`, `team-003` in `feature_list.json`.
- Commits: none.
- Known risk or unresolved issue:
  - The Chrome window couldn't be resized, so the 390px check used a same-origin iframe.
  - Downloads were checked with curl, not clicked, so nothing landed in the owner's Downloads folder.
  - Don't run prettier here. There's no config, and at defaults it reflows whole files (it happened this session and was undone).
- Deployed 2026-11-17 to https://subvera-web.subvera.workers.dev (version 21566b2f), built with `NEXT_PUBLIC_API_URL=https://lionfish-app-as748.ondigitalocean.app`, after Neon was upgraded, the backend pushed and tagging release 5 published. The wrangler login must have access to the account the site lives on (a different login gave Authentication error 10000).
- Next best step: walk the client through it, then rewrite and verify `reviews-001` to `shell-001`.
- Deployed 2026-12-02 to https://subvera-web.subvera.workers.dev (version 732a802f), built with `NEXT_PUBLIC_API_URL=https://lionfish-app-as748.ondigitalocean.app`: GSC v2 changes (Reviews in progress layout and Retry check, finding panel, comment sheet xlsx/CSV, report tags). Neon upgraded and backend pushed first. Checked the live chunks carry the new screens and the production API URL. The first attempt failed with Authentication error 10000 under a login without the Subvera account; re-logging in with the right account fixed it.

### Session 006 (from the backend session, 2026-12-12): GSC Rev02

- Built: Project settings with the Project specifications add-on (mockups 1-3), Standard licences page with add/renew/resubmit and view drawers (4-10), Subvera admin Licence verification (11-12) and Add-ons, sidebar grouped by role with licence badges (13), Members with engineers by project, all members and the invite drawer (14-16), `/invite` accept page (password + authenticator QR), New review Document step that starts empty and Standards step that locks unlicensed standards and adds Project specifications (17-19), full-name tooltip on Reviews and Archive (`components/app/DocTitle.tsx`).
- New building blocks: `Drawer`, `Banner`, `StatTiles` (kit), `RequireRole` (guards), `Select` placeholder/disabled, `Section` aside, `OptionTile` note.
- Verification: `npm run verify` passed (lint, tsc, build, smoke with /licences, /invite, /admin/licences, /admin/addons). Browser end to end against the backend on a scratch database with the fake AI: see the backend `feature_list.json` evidence for each feature.
- Commits: none.
- Deployed 2026-12-13 to https://subvera-web.subvera.workers.dev (version c67cf12c), built with `NEXT_PUBLIC_API_URL=https://lionfish-app-as748.ondigitalocean.app`: GSC Rev02 (commit a72fe89). Neon upgraded, licences added and backend f0e5115 live first. /licences, /invite, /admin/licences, /admin/addons, /settings, /members all 200; chunks point at the production API, no localhost. Emails stay in the server outbox until the Resend variables are set on App Platform.
- Deployed 2026-12-20 to https://subvera-web.subvera.workers.dev (version 0316f601), built with `NEXT_PUBLIC_API_URL=https://lionfish-app-as748.ondigitalocean.app`: GSC Rev03 Start a new review redesign (commit 85df3e2). Backend 25ab1d9 live and production tagging release 2 / V1 MPIDs loaded first. Routes 200; the live wizard chunk carries the Rev03 copy; no localhost. Checks in the backend's `wizard-002`.

# Session Handoff

Fill this in at the end of a long session, or one that touched several areas. Overwrite it each time; the history
lives in `claude-progress.md`.

## Verified Now

- What is currently working: the app runs against the Subvera backend: sign-in with an authenticator code, the metadata-driven wizard, real review jobs (complete and failed), comments, server exports, archive, settings and members. Baseline passes.
- What verification actually ran: browser run on 2026-11-10 against the backend's `scripts/run_with_fake_ai.py` (evidence in `auth-002` and `backend-001`), 390px frames, `SMOKE_PORT=3150 ./init.sh`.

## Changed This Session

- Code or behavior added: `lib/api.ts`; `AppContext.tsx` backed by the API; every app screen and the sign-in form updated; failed-review screen; `instant = false` on app segments.
- Infrastructure or harness changes: `scripts/smoke.sh` refuses an occupied port; `.env.example`; AGENTS.md and README describe the backend; backend gained `exported` and `scripts/run_with_fake_ai.py`.

## Broken Or Unverified

- Known defect: none known.
- Unverified path: project switcher, removing a member, hand-over, reopen, uploads near 100 MB, a real AI provider. The app features `auth-001` to `shell-001` still have prototype-era verification steps.
- Risk for the next session: Next.js 16.4.0 security notice stops some builds and dev starts (retry gets past it). Ports 3000 and 3100 belong to other local apps.

## Next Best Step

- Highest-priority unfinished feature: `landing-001` (unchanged by this session); for the app, rewrite and run the steps of `reviews-001` onwards.
- Why it is next: lowest priority number that isn't `passing`.
- What counts as passing: every step run and recorded, at desktop and 390px.
- What must not change during that step: `lib/api.ts` and the `useApp()` contract, unless verification shows a bug.

## Commands

- Startup: `./init.sh`; backend: `cd ../../python_projects/subvera && FRONTEND_ORIGIN=http://localhost:3005 venv/bin/python scripts/run_with_fake_ai.py`; then `NEXT_PUBLIC_API_URL=http://localhost:5000 npx next dev -p 3005`
- Verification: `SMOKE_PORT=3150 ./init.sh` (or `SKIP_BUILD=1 ./init.sh` for lint + typecheck)
- Focused debug command: `venv/bin/flask otp alex.bennett@company.com` (in the backend) for a sign-in code

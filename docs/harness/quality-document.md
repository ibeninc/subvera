# Quality Document

Codebase health by area. The evaluator rubric asks "did this session do good work?"; this asks "is the project getting
stronger or weaker?". Read it before a session to see where the code is weakest; update it after significant sessions.

**Grades:** A: verified, clean, agent-legible. B: verified, minor gaps. C: works but unverified or hard to follow.
D: broken or major structural problems.

## Product Domains

| Domain | Grade | Verification | Agent Legibility | Test Stability | Key Gaps | Last Updated |
|--------|-------|--------------|------------------|----------------|----------|--------------|
| Landing + scripted demo | C | Smoke only | Good: one file per section, demo scripts at top of file | No automated behaviour test | Demo timing unverified on phones | 2026-10-19 |
| Sign in | B | Browser-verified against the backend (auth-002) | Good | No automated behaviour test | Token in browser storage | 2026-11-10 |
| Reviews list | C | Smoke only | Good | No automated behaviour test | | 2026-10-19 |
| New review wizard | B | Browser-verified with backend metadata (backend-001) | Good: groups per step in `lib/data.ts` | No automated behaviour test | Remount-on-reset relies on `draftVersion` key | 2026-11-10 |
| Review run + findings | B | Browser-verified: real job, complete and failed (backend-001) | Fair: `Findings.tsx` is ~580 lines | No automated behaviour test | Hand-over and reopen not exercised | 2026-11-10 |
| Archive + report | C | Smoke only | Good, report shared via `report.tsx` | No automated behaviour test | | 2026-10-19 |
| Members + settings | C | Smoke only | Good | No automated behaviour test | | 2026-10-19 |

## Architectural Layers

| Layer | Grade | Boundary Enforcement | Agent Legibility | Key Gaps | Last Updated |
|-------|-------|----------------------|------------------|----------|--------------|
| Routes (`app/`) | B | Convention only: server `page.tsx` + client screen | Good | Not lint-enforced | 2026-10-19 |
| App state (`AppContext.tsx`) | B | All data and mutations through `useApp()` -> `lib/api.ts` | Good, one typed `Ctx` | Largest client file (~370 lines) | 2026-11-10 |
| Shared UI (`components/app`, `components/ui`) | B | Convention only | Good, JSDoc on exports | | 2026-10-19 |
| Data (`lib/data.ts`) | B | Types and pure helpers; marketing sample content kept separate | Good | | 2026-11-10 |
| Backend client (`lib/api.ts`) | B | Only file that calls `fetch` for app data | Good | Not lint-enforced | 2026-11-10 |
| Styling (`globals.css` tokens) | B | Convention only | Good | `DESIGN.md` colours/fonts are superseded but still in the file | 2026-10-19 |
| Harness | B | `init.sh` + smoke (now refuses a busy port) | Good | No browser-level automated tests; Next.js security notice makes builds flaky until upgraded | 2026-11-10 |

## Change History

### 2026-10-19

- Changes: harness added (session 001). First snapshot.
- Domains promoted: none
- Domains demoted: none
- New gaps identified: no feature browser-verified; README routes were stale (fixed); `Findings.tsx` size.
- Gaps closed: no standard verification path existed (now `npm run verify`).

### 2026-11-10

- Changes: app wired to the Subvera backend (session 003).
- Domains promoted: Sign in, New review wizard, Review run + findings (C -> B, browser-verified against the backend).
- Domains demoted: none.
- New gaps identified: app features `auth-001` to `shell-001` have prototype-era verification steps; Next.js 16.4.0 security notice; ports 3000/3100 taken locally.
- Gaps closed: in-memory state; `window.print()` PDF (now a server download); simulated review run.

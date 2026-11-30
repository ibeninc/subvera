# Subvera — web

Next.js 16 (App Router) + Tailwind CSS v4 + Motion. Marketing site and app for Subvera. The app talks to the Subvera
backend (the Flask API in `python_projects/subvera`).

- **Layout, rhythm and motion:** `DESIGN.md`
- **Colour, type and logo:** Subvera Brand Sheet v1.0 (Depth Navy `#0E2A47`, Sea Teal `#14B8A6`, Deep Blue `#143A63`, Slate `#8A94A6`, Mist `#F5F7FA`; Space Grotesk + IBM Plex Sans, IBM Plex Mono for clause references)
- **Content:** Subvera app mockups

## Run

Needs Node 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL: where the backend runs
npm run dev      # http://localhost:3000
npm run build    # production build, same as Vercel runs
npm run lint
npm run verify   # lint + typecheck + build + route smoke test
```

The app screens need the backend. In `python_projects/subvera`, run `flask seed` once, then `flask run --port 5000`
(or `python scripts/run_with_fake_ai.py` to try the full flow without an AI key). Its `FRONTEND_ORIGIN` must be this
app's URL, for CORS. Sign in with a seeded user; `flask otp <email>` prints the current authentication code.

## Working with coding agents

Agents start from `AGENTS.md` (Claude Code reads it through `CLAUDE.md`). Run `./init.sh` to install and verify.
Feature state is in `feature_list.json`, the session log in `claude-progress.md`, and the rest of the harness in
`docs/harness/`.

## Deploy (Cloudflare Workers)

The app builds for Cloudflare Workers with the [OpenNext adapter](https://opennext.js.org/cloudflare)
(`open-next.config.ts`, `wrangler.jsonc`). The Worker is named `subvera-web`.

```bash
NEXT_PUBLIC_API_URL=https://<api> npm run preview   # build, then serve it in the Workers runtime at :8787
NEXT_PUBLIC_API_URL=https://<api> npm run deploy    # build and deploy (npx wrangler login first)
```

`NEXT_PUBLIC_API_URL` is inlined at build time, so set it for every build, then set the backend's
`FRONTEND_ORIGIN` to the Worker's URL. Prerendered pages are served from the build's static assets
(`staticAssetsIncrementalCache`); there is no runtime cache to set up because screens fetch their data in the browser.

Cache Components (`cacheComponents` in `next.config.ts`) is off: on the Workers runtime it hangs every request
(opennextjs-cloudflare issues #1450 and #1464). Turn it back on once the adapter supports it.

## Deploy (Vercel)

Import the repo in Vercel and keep the defaults: framework **Next.js**, install `npm ci` (from `package-lock.json`),
build `next build`, no output directory override. Set `NEXT_PUBLIC_API_URL` to the backend's public URL. Next.js
inlines it at build time, so redeploy after changing it, and set the backend's `FRONTEND_ORIGIN` to this site's URL.
Every push to the default branch deploys to production; other branches get preview URLs.

The browser uploads PDFs straight to the backend (up to 100 MB), not through a Vercel function, whose request body
limit is far smaller.

Commit `package-lock.json` with any dependency change so Vercel installs exactly the same versions.

## Routes

| Route | Screen |
|---|---|
| `/` | Landing page, with a scripted product demo under the hero (cursor on desktop, taps on phones) |
| `/sign-in` | Sign in: email, password and the authenticator code |
| `/reviews` | Reviews in progress for the selected project, searchable |
| `/reviews/new` | New review wizard, driven by the controlled metadata: document, then only the scope steps the document type needs (umbilical scope, project phase, analysis, termination and ancillary, installation), then standards and upload |
| `/reviews/[id]` | Review in progress (polls the backend job), then findings: filters, search, include or exclude each issue from the comment sheet, notes, hand-over, finish and archive; or why it failed |
| `/reviews/[id]/archived` | Review archived: download the comment sheet, see what's in it, go to the archived review |
| `/archive` | Archived reviews, searchable, with who archived each one |
| `/archive/[id]` | Archived review: comment sheet download, details, history, report preview and PDF, reopen |
| `/members`, `/settings` | Team and project settings |

`/dashboard` and `/documents` redirect to `/reviews`, and `/reports` to `/archive` (`next.config.ts`).

App data comes from the backend through `lib/api.ts` and `components/app/AppContext.tsx`. The sign-in token is kept
in browser storage ("Keep me signed in" uses localStorage, otherwise the session ends with the tab).

## Where things live

- `app/globals.css`: design tokens (`@theme`), type scale, dot-grid backgrounds
- `components/ui`: Button, Logo (inline SVG, geometry in `logo-geometry.ts`), StackCard, Slider
- `components/sections`: landing page sections. `demo.tsx` is the scripted demo engine shared by
  `ProductShot.tsx` (desktop) and `MobileDemo.tsx` (phones and tablets); each file has its scripts at the top
- `components/visuals`: animated feature panels
- `components/app`: app shell (sidebar, mobile menu), shared UI (`ui.tsx`), page building blocks (`kit.tsx`),
  wizard form controls, app state (`AppContext.tsx`)
- `lib/api.ts`: the backend client (token, requests, downloads)
- `lib/data.ts`: app types and helpers, plus the marketing demo's sample content
- `public/brand`: logo files for use outside the site (SVG lockups and marks). The site itself renders the logo inline.
- `scripts/build-logo.py`: regenerates the logo SVGs, `components/ui/logo-geometry.ts` and the app icons from one
  geometry. Needs `pip install fonttools brotli pillow` and one prior app run (it reads Space Grotesk from `.next`).

## Not wired up yet

The demo request form on the landing page is front-end only. Company SSO isn't offered: sign-in is email, password and
an authenticator code.

# FitLife

FitLife is a fitness and wellness web app: a training journal, on-device form coach, nutrition diary, weekly plan, admin console, and a wellness guide that answers from a curated local index with citations instead of free-form medical generation.

## What is in this repository

| Folder | Purpose |
| --- | --- |
| `react/` | React 19 + Vite single-page app. Includes the Training Journal, Today/Progress pages, Form Coach (MediaPipe pose model runs in a Web Worker in the browser), Nutrition diary, Senior and Natural Wellness guides, AI Companion, and the Admin dashboard. |
| `backend/` | Express API. `server.js` is the legacy MongoDB server. `server-postgres.js` starts the PostgreSQL API (`postgres/app.js`) locally, and `api/index.js` serves the same app as a Vercel serverless function. `rag/` is the local retrieval engine behind the wellness guide. |
| `supabase/migrations/` | PostgreSQL schema for the `fitlife` schema: tables, constraints, row-level security, and grants. |
| `backend/postgres/` | PostgreSQL routers and stores. Every owner-scoped query filters by the authenticated user; writes validate shapes and limits before touching the database. |
| `docs/` | Engineering notes: `FORM-COACH.md`, `WELLNESS.md`, `SEARCH.md`, `LOCAL-INDEX.md`, `JOURNAL-QA.md`, and the original plans in `superpowers/plans/`. |
| `run-local.py` | Windows helper that boots a private local PostgreSQL 16 instance, applies migrations, and starts the PostgreSQL API and Vite dev server. |
| `.github/workflows/ci.yml` | CI: backend tests, PostgreSQL schema/API tests, React lint and build, unit tests, and Playwright smoke tests. |

## Features

- **Training Journal** - exercise library, per-set logging, rest timer, workout history, undo, and revision-checked sync across devices. Offline edits are kept locally and conflicts are reported rather than silently overwritten.
- **Form Coach** - camera-based rep and form cues for squat, push-up, bicep curl, lunge, shoulder press and plank. Pose frames stay on the device; only session metrics are saved.
- **Nutrition** - meal diary, quick log, optional photo analysis, and daily nutrient totals.
- **Today / Progress** - weekly routine, intake summary, up to ten recent saved coach sessions, and linkable progress periods.
- **Wellness guides** - Senior Wellness and Natural Wellness articles with a local semantic index (`backend/rag/`) and cited answers. Emergency phrases bypass retrieval and point to emergency services.
- **AI Companion / Guide** - local retrieval answers by default; optional Gemini navigation is limited to a fixed allowlist of page targets and never receives free-form health details.
- **Accounts and admin** - email/password and optional Google sign-in, profile and preference editing, and an admin dashboard for account status changes with an audit trail.

## Quick start (local PostgreSQL preview)

Requirements: Node.js 22+, Python 3, and PostgreSQL 16 binaries. On Windows, `run-local.py` expects them at `%LOCALAPPDATA%\FitLifeDev\pgsql\bin` (client tools and server).

```powershell
npm --prefix backend install
npm --prefix react install
python run-local.py
```

This starts a private PostgreSQL instance on `127.0.0.1:55437` (data and generated password under `%LOCALAPPDATA%\FitLifeDev`), applies `supabase/migrations`, starts the PostgreSQL API on `http://127.0.0.1:5000`, and starts Vite at `http://localhost:5173`. Press Ctrl+C to stop the Node processes and PostgreSQL. `python run-local.py --check` performs the same startup checks and exits.

Manual setup instead of the helper:

1. Create a local PostgreSQL database and run `npm --prefix backend run migrate:postgres` with `DATABASE_URL` set to it (migrations use the owner/migration role).
2. Copy `backend/.env.example` to `backend/.env` and fill in `DATABASE_URL`, `JWT_SECRET`, `FRONTEND_URL`, `PORT` and `NODE_ENV=development`.
3. Start the API from `backend/` with `node server-postgres.js` (or `npm run start:postgres-core`).
4. Start the frontend from `react/` with `VITE_API_URL=http://localhost:5000 npm run dev`.

`server-postgres.js` intentionally refuses to run outside `development`/`test`, against non-loopback databases, or with URL options. Hosted deployment uses `backend/api/index.js` instead (see below). The static frontend can be built and deployed on its own (`netlify.toml`, `react/vercel.json`).

The legacy MongoDB server (`npm --prefix backend start`) is still present for older endpoints and scripts; it is not part of the PostgreSQL deployment.

## Deploy the PostgreSQL API on Vercel

The backend's Vercel project uses Root Directory `backend`. `backend/vercel.json` rewrites every path to the serverless function `backend/api/index.js`, which serves the same `createPostgresApp()` API as `server-postgres.js` using the `DATABASE_URL` environment variable. The legacy `server.js` is no longer used by Vercel once this is deployed.

1. **Apply migrations once** with a direct or Session pooler connection (the migration owner), from `backend/`:

   ```powershell
   $env:DATABASE_URL = "postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=verify-full"
   npm run migrate:postgres
   ```

   The URL must include `sslmode=verify-full`; `uselibpqcompat` is rejected. Do not apply the same files with the Supabase CLI or SQL editor.

2. **Set Vercel environment variables** on the backend project (Production and Preview as needed):

   - `DATABASE_URL` - Supabase **Transaction pooler** URL for the runtime (host `aws-0-<region>.pooler.supabase.com`, port `6543`, user `postgres.<project-ref>`), ending in `sslmode=verify-full`. The direct `db.<project-ref>.supabase.co` host is IPv6-only and is not suitable for Vercel functions. Remove `MONGODB_URI`.
   - `JWT_SECRET` - long random secret (at least 32 characters).
   - `FRONTEND_URL` - exact frontend origin, e.g. `https://fitlife-admin.vercel.app` (no path, trailing slash is normalized).
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` - for Google sign-in; register the exact callback `https://<backend-host>/api/v1/auth/google/callback` in Google Cloud too.
   - Optional: `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FOOD_MODEL`, `YOUTUBE_API_KEY`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`.

   The handler fails on cold start, with a server-side message only, if `DATABASE_URL` (unverified), `JWT_SECRET` or `FRONTEND_URL` is missing.

3. **Set the frontend project's `VITE_API_URL`** to the backend origin (e.g. `https://fitlife-backend.vercel.app`) and `VITE_SITE_URL` to the frontend origin, then redeploy the frontend. `react/src` falls back to `https://fitlife-backend.vercel.app` when `VITE_API_URL` is unset.

4. **Verify** `GET https://<backend-host>/api/health` (`200`, `status: healthy`) and `GET https://<backend-host>/api/health/db` (`200`, `status: ready`).

Notes for the serverless runtime: each function instance keeps at most four pooled database connections, so use Supabase's Transaction pooler; the in-memory rate limiter is per instance, not shared across functions. The database owner connection works out of the box; for stricter isolation provision a restricted runtime login and RLS policies as described in `backend/POSTGRES-MIGRATION.md`.

## Environment variables

Server-side (`backend/.env`, see `backend/.env.example`):

- `DATABASE_URL` - PostgreSQL connection string. Remote hosts require `sslmode=verify-full`. Local development uses `127.0.0.1`; migrations use the direct or Session pooler connection; the Vercel runtime uses the Transaction pooler (port `6543`).
- `JWT_SECRET`, `JWT_EXPIRE` - session token signing.
- `FRONTEND_URL`, `PORT`, `NODE_ENV`, `API_VERSION` - CORS origin and server settings.
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` - optional Google sign-in.
- `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FOOD_MODEL` - optional AI features; leave empty to disable.
- `YOUTUBE_API_KEY` - optional Form Coach video search.
- `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS` - API rate limiting.

Frontend (`react/.env.local`):

- `VITE_API_URL` - API origin. Never put secrets in `VITE_*` variables; they are shipped to the browser.
- `VITE_SITE_URL` - public HTTPS frontend origin used at build time for canonical URLs, `sitemap.xml` and `robots.txt`. Without it the build is marked non-indexable (see `docs/SEARCH.md`).

## Testing

Backend (from `backend/`):

```bash
npm test                                # unit tests, no database needed
npm run test:postgres-schema            # needs a fresh disposable loopback fitlife_test database
npm run test:postgres-api               # same database; includes admin, journal, form coach and wellbeing
```

Set `FITLIFE_TEST_DATABASE_URL` to the disposable database for the PostgreSQL tests. Never point them at personal or hosted data.

Frontend (from `react/`):

```bash
npm run lint
VITE_API_URL=http://127.0.0.1:4177 npm run build
node --test tests/seo.test.js tests/form-coach-engine.test.js tests/journal-session.test.js tests/coach-progress.test.js
npx playwright install chromium
npm run preview -- --host 127.0.0.1 --port 4177 --strictPort   # in a second shell
node tests/landing-smoke.cjs   # and the other smoke scripts listed in .github/workflows/ci.yml
```

`node tests/wellbeing-integration.cjs` needs the migrated disposable database and starts its own preview proxy; stop any other preview on port 4177 first. The full CI sequence is in `.github/workflows/ci.yml`.

## Architecture notes

- The guide (`backend/rag/`) reads curated JSON from `react/src/wellness/` and shared action definitions from `react/src/wellness/tools.js`, so ship `backend/` and `react/` together. The index cache lives under `~/.cache/fitlife/` and is rebuilt incrementally; feature-version changes invalidate old entries.
- Wellness content is general information, not medical advice or diagnosis. Emergency phrases return a fixed warning and a MedlinePlus reference before any retrieval runs.
- The frontend build generates a separate HTML file per public route with its own title, description, canonical URL and structured data (`react/scripts/search-pages.js`); private routes are `noindex`. Serve clean URLs with those route files rather than an SPA catch-all (`docs/SEARCH.md`).

## License

MIT

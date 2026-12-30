# Deploying the FitLife backend on Vercel

`backend/vercel.json` rewrites every route to `backend/api/index.js`, the serverless entry point for the PostgreSQL API (`createPostgresApp()`). The Vercel project must keep its Root Directory set to `backend`.

The legacy `server.js` / Mongoose API is not used by this deployment. Remove `MONGODB_URI` from the Vercel project.

## Required environment variables

- `DATABASE_URL` - Supabase **Transaction pooler** URL (host `aws-0-<region>.pooler.supabase.com`, port `6543`, user `postgres.<project-ref>`) ending in `sslmode=verify-full`. Do not use `uselibpqcompat`. The direct `db.<project-ref>.supabase.co` host is IPv6-only and is not suitable for Vercel functions.
- `JWT_SECRET` - long random secret (at least 32 characters).
- `FRONTEND_URL` - exact frontend origin, for example `https://fitlife-admin.vercel.app` (no path; a trailing slash is normalized).
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` - for Google sign-in. Register the exact callback `https://<backend-host>/api/v1/auth/google/callback` in Google Cloud.
- Optional: `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FOOD_MODEL`, `YOUTUBE_API_KEY`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX_REQUESTS`.

The function refuses to start (server-side error only) if `DATABASE_URL` is missing or unverified, or `JWT_SECRET` or `FRONTEND_URL` is missing or malformed.

## Before the first request

Apply the migrations once from a machine with the direct or Session pooler connection (migration owner):

```powershell
cd backend
$env:DATABASE_URL = "postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres?sslmode=verify-full"
npm run migrate:postgres
```

Do not apply the same files through the Supabase CLI or SQL editor.

## Verify

- `GET https://<backend-host>/api/health` returns `200` with `{"success":true,"status":"healthy",...}`.
- `GET https://<backend-host>/api/health/db` returns `200` with `{"success":true,"database":"postgresql","status":"ready"}`.
- `POST https://<backend-host>/api/v1/auth/login` works from the deployed frontend origin.

## Common errors

- `FUNCTION_INVOCATION_FAILED` with `Remote DATABASE_URL requires sslmode=verify-full`: add `sslmode=verify-full` to the pooler URL and make sure `uselibpqcompat` is absent.
- `FUNCTION_INVOCATION_FAILED` with `JWT_SECRET is required` or `FRONTEND_URL is required`: set the missing variable and redeploy.
- `503` on `/api/health/db` or `database: unavailable`: the function cannot reach PostgreSQL, migrations are missing, or the runtime role lacks the grants checked by the readiness query.
- Browser requests fail with a CORS error: `FRONTEND_URL` does not exactly match the frontend origin, or the frontend was built with the wrong `VITE_API_URL`.
- Google sign-in returns `400 Start Google sign-in from the FitLife login page`: open `/api/v1/auth/google/start?flow=<value>` from the app's sign-in button, not the bare callback URL.

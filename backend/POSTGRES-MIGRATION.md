# FitLife PostgreSQL migration status

**Not ready for cutover.** The PostgreSQL core API runs separately for local development and tests. The production entry point (`server.js`, `npm start`, and Vercel) still serves the complete MongoDB API. Setting `DATABASE_URL` does not switch that entry point. The preview neither connects to MongoDB nor mounts its routes; it refuses production, Vercel, and remote database URLs. No legacy import is planned.

## Verify locally

Use PostgreSQL 16 or newer and create a dedicated empty `fitlife_test` database on loopback. From `backend/`, set `FITLIFE_TEST_DATABASE_URL` in the environment and run `npm run test:postgres-schema` and `npm run test:postgres-api`. CI runs both against a disposable PostgreSQL service. The **core** API gate covers readiness, contact persistence, email registration/login/password changes, profiles/preferences/metrics, and Google identity persistence (with only the external Google exchange replaced by a fixture). It also checks database failure and production refusal. A green core gate is not a full API release gate.

For a local preview, set `NODE_ENV=development`, a local `JWT_SECRET`, and a server-side loopback `DATABASE_URL` (no URL options), then run `npm run migrate:postgres` and `npm run start:postgres-core`. The preview binds to `127.0.0.1` on `PORT` (default `5000`) and does not migrate on startup. `/api/health` reports liveness; `/api/health/db` checks connectivity, the migration ledger and core table grants without exposing connection details. The preview reuses [the verified Google OAuth flow](GOOGLE-SIGN-IN.md) and maps users by provider subject, never email alone.

The preview serves the existing `/api/v1/auth`, `/api/v1/users`, and `/api/v1/contact` endpoints. Account responses retain `_id` (now a UUID), `id`, and profile fields. Only the owner gets the full profile. `GET /api/v1/users/profile/:id` returns names and profile picture for a public profile; a non-owner gets `404` for a private profile. `/users/stats` retains placeholder counts until workout and nutrition data migrate.

## Schema and future hosted setup

`npm run migrate:postgres` reads a server-side `DATABASE_URL` from the environment. It runs SQL in `supabase/migrations/` in a transaction and tracks applied files in `fitlife.schema_migrations`. Use one migration mechanism: do not also apply the same files using Supabase CLI or the SQL editor. Only run the command against the authorized, dedicated target. Do not put database URLs in command-line arguments, Git, or `VITE_*` variables. Remote connections require certificate and hostname verification (`sslmode=verify-full`); supply the appropriate CA trust to Node if needed. For hosted migrations, use the direct or session-mode connection as appropriate for the local network. The future API should use the Supabase transaction pooler and unnamed parameterized queries.

The `fitlife` schema is not intended for PostgREST. RLS is on and browser roles get no grants or policies. Before hosted API cutover, provision a restricted server role and applicable RLS access so the runtime does not use the migration owner. Do not expose the owner connection or service-role keys to the browser. Application SQL must apply owner predicates to private reads and writes since the JWT identifies users at the API layer, not at the PostgreSQL layer.

## Routes still on MongoDB

These routes are not mounted in the PostgreSQL preview:

| Existing live surface | Persistence to replace |
| --- | --- |
| `workouts` | Workout and exercise CRUD, lifecycle, creator projections, public visibility and completion counts |
| `nutrition` | Plan creation/history/visibility, food and meal queries, owned meal joins, atomic daily intake UPSERT |
| `ai-assistant`, `fitness-advice` | Companion chat create/history/delete, recommendation persistence (including related food and meals), profile context |
| `testimonials` | Moderated testimonials, reporting counts, owner operations |

The existing Mongo seed, index, connection, and diagnostic scripts are for the *current* runtime only. Do not run them as PostgreSQL setup. Replace or retire them once all mounted routes switch in one release; do not create a split-backend fallback.

Before cutover: validate a dedicated hosted database and restricted runtime role. Extend the core gate to cover the full API, including two-user lifecycle/ownership checks, concurrent intake, chat history, and database outage/recovery. Verify Google sign-in on staging with an authorized account. Keep the previous deployment and its environment untouched until approval; rollback means redeploy that known-good artifact. Do not drop either database during rollback or assume records written after customer onboarding can be rolled back without reconciliation.

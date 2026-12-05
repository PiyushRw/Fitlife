# FitLife PostgreSQL migration status

**Not ready for cutover.** The migration creates a private schema on a fresh database, but the Express app still uses MongoDB. Setting `DATABASE_URL` does not change what serves requests. Do not deploy this as a PostgreSQL release or alter the old database. No legacy import is planned.

## Verify locally

Use PostgreSQL 16 or newer and create a dedicated empty `fitlife_test` database on loopback. From `backend/`, supply `FITLIFE_TEST_DATABASE_URL` through the environment and run `npm run test:postgres-schema`. CI uses a disposable PostgreSQL service. `npm run test:postgres-api` is a separate, intentionally red release gate until the runtime migrates; it checks readiness, registration, password login, the account/profile API and contact persistence. It does not start the legacy server while the PostgreSQL entry point is missing.

`npm run migrate:postgres` reads a server-side `DATABASE_URL` from the environment. It runs SQL in `supabase/migrations/` in a transaction and tracks applied files in `fitlife.schema_migrations`. Use one migration mechanism: do not also apply the same files using Supabase CLI or the SQL editor. Only run the command against the authorized, dedicated target. Do not put database URLs in command-line arguments, Git, or `VITE_*` variables. Remote connections require certificate and hostname verification (`sslmode=verify-full`); supply the appropriate CA trust to Node if needed. For hosted migrations, use the direct or session-mode connection as appropriate for the local network. The future API should use the Supabase transaction pooler and unnamed parameterized queries.

The `fitlife` schema is not intended for PostgREST. RLS is on and browser roles get no grants or policies. The migration owner can provision a separate least-privilege server role when the API is migrated; do not expose the owner connection or service-role keys to the browser. Application SQL must apply owner predicates to private reads and writes since the current JWT identifies users at the API layer, not at the PostgreSQL layer.

## Remaining runtime work

| Existing live surface | Persistence to replace |
| --- | --- |
| `auth`, `users`, auth middleware | User registration/login, profiles, preferences and metric updates, password updates, Google subject-to-account lookup |
| `workouts` | Workout and exercise CRUD, lifecycle, creator projections, public visibility and completion counts |
| `nutrition` | Plan creation/history/visibility, food and meal queries, owned meal joins, atomic daily intake UPSERT |
| `ai-assistant`, `fitness-advice` | Companion chat create/history/delete, recommendation persistence (including related food and meals), profile context |
| `testimonials`, `contact` | Moderated testimonials, reporting counts, owner operations, contact writes |
| `/api/health` and `/api/health/db` | PostgreSQL liveness/schema readiness without leaking connection details |

The existing Mongo seed, index, connection, and diagnostic scripts are for the *current* runtime only. Do not run them as PostgreSQL setup. Replace or retire them once all mounted routes switch in one release; do not create a split-backend fallback.

Before cutover: validate a dedicated hosted database, run the full API integration gate plus two-user lifecycle/ownership checks, concurrent intake, chat history and readiness when the database is down. Verify Google sign-in on staging with an authorized account. Keep the previous deployment and its environment untouched until approval; rollback means redeploy that known-good artifact. Do not drop either database during rollback or assume records written after customer onboarding can be rolled back without reconciliation.

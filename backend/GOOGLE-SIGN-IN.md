# Google sign-in

Create a **Web application** OAuth client in Google Auth Platform and add the staging Google accounts as test users if the consent screen is in testing. In **Authorized redirect URIs**, register the exact backend callback, including its scheme and port:

- Local backend on port 5000: `http://localhost:5000/api/v1/auth/google/callback`
- Hosted backend: `https://<backend-host>/api/v1/auth/google/callback`

Use Node.js 22 or newer for the backend. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI` (the exact registered value), `FRONTEND_URL` (the frontend origin), and `JWT_SECRET`. The frontend needs only `VITE_API_URL`, pointing to the same backend origin; it does not need a Google secret. Keep `API_VERSION=v1` for this callback. For local development use `VITE_API_URL=http://localhost:5000`, `FRONTEND_URL=http://localhost:5173`, and the local callback above. `localhost` and `127.0.0.1` do not share cookies. Check `/api/health/db` before attempting sign-in; a `503` means the app cannot finish account sign-in even if Google succeeds.

The browser starts at the FitLife **Continue with Google** button. The callback uses Google's verified ID token, state, nonce and PKCE. FitLife identifies an account by the Google subject, not just email; an existing password account with the same email must sign in by password, since account linking is not implemented. The frontend accepts the returned FitLife session only in the tab that initiated sign-in and removes its URL fragment. Neither the session token nor Google tokens are placed in frontend query parameters.

`npm test` uses fixture OAuth callbacks, and `react/tests/journal-smoke.cjs` exercises the sign-in handoff with a fixture session. These tests do not contact Google. Before release, verify first sign-in and repeat sign-in with an authorized staging Google account, cancellation, and email sign-in separately. Confirm the app lands on `/profile`, the URL has no token, and no code, state, or authorization value is persisted by hosting or request logs. Google currently uses the existing User model; do not treat this as proof of Supabase authentication or persistence. See [PostgreSQL migration status](POSTGRES-MIGRATION.md).

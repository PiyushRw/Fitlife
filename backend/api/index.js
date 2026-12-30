// Vercel serverless entry point for the PostgreSQL API.
// The Vercel project Root Directory is `backend`; vercel.json rewrites every
// route here. Local development keeps using server-postgres.js.
import { validateConnectionString } from '../config/postgres.js';
import { createPostgresApp } from '../postgres/app.js';

function requiredEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

// Fail on cold start with a clear server-side message instead of a 500/503 on
// the first request. Values are never logged or returned to the client.
const databaseUrl = requiredEnv('DATABASE_URL');
validateConnectionString(databaseUrl);
requiredEnv('JWT_SECRET');

const frontend = new URL(requiredEnv('FRONTEND_URL'));
if (!['https:', 'http:'].includes(frontend.protocol) || frontend.username || frontend.password ||
    frontend.search || frontend.hash || frontend.pathname !== '/') {
  throw new Error('FRONTEND_URL must be an origin such as https://app.example.com');
}
// Normalize a trailing slash so Express CORS origin matching and OAuth redirects agree.
process.env.FRONTEND_URL = frontend.origin;

const app = createPostgresApp();
// Vercel terminates TLS at its proxy and forwards the client address in
// X-Forwarded-For; trusting one hop gives rate limiting the real client IP.
app.set('trust proxy', 1);

export default app;

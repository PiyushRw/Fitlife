import dotenv from 'dotenv';

dotenv.config();

async function localApp() {
  const { NODE_ENV, VERCEL, DATABASE_URL, JWT_SECRET } = process.env;
  if (!['development', 'test'].includes(NODE_ENV) || VERCEL) {
    throw new Error('The PostgreSQL core preview is disabled outside local development and tests');
  }
  let url;
  try { url = new URL(DATABASE_URL); } catch { /* Report the safe configuration error below. */ }
  if (!url || !['postgresql:', 'postgres:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.search || url.hash) {
    throw new Error('The PostgreSQL core preview requires a loopback DATABASE_URL without URL options');
  }
  if (!JWT_SECRET?.trim()) throw new Error('JWT_SECRET is required');

  const { createPostgresApp } = await import('./postgres/app.js');
  const app = createPostgresApp();
  if (NODE_ENV === 'development') app.listen(Number(process.env.PORT || 5000), '127.0.0.1');
  return app;
}

export default await localApp();
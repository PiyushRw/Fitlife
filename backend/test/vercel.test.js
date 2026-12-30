import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { validateConnectionString } from '../config/postgres.js';
import { listen } from './app-server.js';

const remote = 'postgresql://postgres.ref:secret@aws-0-ap-south-1.pooler.supabase.com:6543/postgres';
const handlerCode = "await import('./api/index.js')";

test('remote database URLs require certificate and hostname verification', () => {
  assert.equal(validateConnectionString(`${remote}?sslmode=verify-full`).hostname, 'aws-0-ap-south-1.pooler.supabase.com');
  assert.throws(() => validateConnectionString(remote), /sslmode=verify-full/);
  assert.throws(() => validateConnectionString(`${remote}?sslmode=require`), /sslmode=verify-full/);
  assert.throws(() => validateConnectionString(`${remote}?sslmode=verify-full&uselibpqcompat=true`), /sslmode=verify-full/);
  assert.throws(() => validateConnectionString('mysql://localhost/db'), /PostgreSQL protocol/);
  assert.throws(() => validateConnectionString(''), /DATABASE_URL is required/);
  assert.equal(validateConnectionString('postgresql://postgres:pass@127.0.0.1:55437/fitlife_dev').port, '55437');
});

test('the Vercel handler serves the PostgreSQL app with proxy trust and makes no database connection at boot', async () => {
  const previous = Object.fromEntries(['DATABASE_URL', 'JWT_SECRET', 'FRONTEND_URL']
    .map(key => [key, process.env[key]]));
  process.env.DATABASE_URL = `${remote}?sslmode=verify-full`;
  process.env.JWT_SECRET = 'vercel-fixture-signing-key-not-for-production';
  process.env.FRONTEND_URL = 'https://app.example.test/';
  try {
    const { default: handler } = await import('../api/index.js');
    assert.equal(handler.get('trust proxy'), 1);
    assert.equal(process.env.FRONTEND_URL, 'https://app.example.test');
    const api = await listen(handler);
    try {
      await api.get('/api/health').expect(200).expect(({ body }) => assert.equal(body.status, 'healthy'));
      await api.get('/not-a-route').expect(404).expect(({ body }) => assert.equal(body.error, 'Not Found'));
    } finally {
      await api.close();
    }
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('the Vercel handler fails fast on missing or unverified configuration', () => {
  const base = { ...process.env, DATABASE_URL: `${remote}?sslmode=verify-full`,
    JWT_SECRET: 'vercel-fixture-signing-key-not-for-production', FRONTEND_URL: 'https://app.example.test' };
  const run = env => spawnSync(process.execPath, ['--input-type=module', '-e', handlerCode], {
    cwd: new URL('../', import.meta.url), env, encoding: 'utf8',
  });
  const missingSecret = run({ ...base, JWT_SECRET: '' });
  assert.equal(missingSecret.status, 1);
  assert.match(missingSecret.stderr, /JWT_SECRET is required/);
  const unverified = run({ ...base, DATABASE_URL: remote });
  assert.equal(unverified.status, 1);
  assert.match(unverified.stderr, /Remote DATABASE_URL requires sslmode=verify-full/);
  const badFrontend = run({ ...base, FRONTEND_URL: 'https://app.example.test/app' });
  assert.equal(badFrontend.status, 1);
  assert.match(badFrontend.stderr, /FRONTEND_URL must be an origin/);
});

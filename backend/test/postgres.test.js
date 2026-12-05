import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import test, { after, before } from 'node:test';
import pg from 'pg';
import request from 'supertest';

// The integration command requires an explicitly dedicated, disposable database.
const url = new URL(process.env.FITLIFE_TEST_DATABASE_URL);
assert.equal(url.pathname, '/fitlife_test');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
process.env.DATABASE_URL = url.href;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-fixture-signing-key-not-for-production';
const { closeDatabase, createDatabase, migrate } = await import('../postgres/database.js');
const inspect = new pg.Pool({ connectionString: url.href });
const emails = [];
const prefix = '/api/v1';
let api;
let migrated = false;
const credentials = () => {
  const email = `${crypto.randomUUID()}@example.test`;
  emails.push(email);
  return { email, password: 'fixture-only-password' };
};
const bearer = token => `Bearer ${token}`;
const register = (account, client = api) => client.post(`${prefix}/auth/register`).send({ firstName: 'Fixture', ...account });

before(async () => {
  assert.equal(typeof migrate, 'function', 'PostgreSQL migration entry point is missing');
  const { default: app } = await import('../server-postgres.js');
  await migrate();
  await migrate();
  migrated = true;
  api = request(app);
});

after(async () => {
  try {
    if (migrated) {
      await inspect.query('DELETE FROM fitlife.contact_messages WHERE email = ANY($1)', [emails]);
      await inspect.query('DELETE FROM fitlife.users WHERE email = ANY($1)', [emails]);
    }
  } finally {
    await Promise.all([inspect.end(), closeDatabase?.()]);
  }
});

test('fresh PostgreSQL supports health, email sessions, private profiles and contact', async () => {
  await api.get('/api/health/db').expect(200).expect(({ body }) => {
    assert.equal(body.database, 'postgresql');
    assert.equal(body.status, 'ready');
  });
  const account = credentials();
  const { body: registration } = await register(account).expect(201);
  const { body: login } = await api.post('/api/v1/auth/login').send(account).expect(200);
  assert.equal(registration.data.user._id, login.data.user._id);
  assert.ok(!('password' in login.data.user));
  const auth = `Bearer ${login.data.token}`;
  await api.put('/api/v1/auth/profile').set('Authorization', auth).send({ firstName: 'Updated' }).expect(200);
  await api.get('/api/v1/auth/me').set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.equal(body.data.user.firstName, 'Updated');
  });
  await api.get(`/api/v1/users/profile/${login.data.user._id}`).set('Authorization', auth).expect(200);
  const { body: contact } = await api.post('/api/v1/contact').send({ name: 'Fixture', email: account.email, subject: 'Fixture subject', message: 'Fixture message' }).expect(201);
  assert.ok(contact.data._id);
  const { rows: [stored] } = await inspect.query('SELECT email, message FROM fitlife.contact_messages WHERE id = $1', [contact.data._id]);
  assert.deepEqual(stored, { email: account.email, message: 'Fixture message' });
});

test('case-insensitive registration is atomic and password changes persist without exposing credentials', async () => {
  const account = credentials();
  const responses = await Promise.all([register(account), register({ ...account, email: account.email.toUpperCase() })]);
  assert.deepEqual(responses.map(result => result.status).sort(), [201, 400]);
  const { user, token } = responses.find(result => result.status === 201).body.data;
  const { rows: [stored] } = await inspect.query('SELECT email, password_hash FROM fitlife.users WHERE id = $1', [user._id]);
  assert.equal(stored.email, account.email);
  assert.match(stored.password_hash, /^\$2[aby]\$12\$/);
  const auth = bearer(token);
  await api.put(`${prefix}/auth/change-password`).set('Authorization', auth)
    .send({ currentPassword: 'wrong-fixture-password', newPassword: 'new-fixture-password' }).expect(401);
  await api.put(`${prefix}/auth/change-password`).set('Authorization', auth)
    .send({ currentPassword: account.password, newPassword: 'new-fixture-password' }).expect(200);
  await api.post(`${prefix}/auth/login`).send(account).expect(401);
  await api.post(`${prefix}/auth/login`).send({ email: account.email.toUpperCase(), password: 'new-fixture-password' }).expect(200);
  await api.post(`${prefix}/auth/logout`).set('Authorization', auth).expect(200);
});

test('preferences and metrics persist; private fields stay with the account owner', async () => {
  const { body: { data } } = await register(credentials()).expect(201);
  const { body: { data: other } } = await register(credentials()).expect(201);
  const auth = bearer(data.token);
  await api.get(`${prefix}/users/preferences`).expect(401);
  await api.post(`${prefix}/users/preferences`).set('Authorization', auth)
    .send({ goal: 'Strength', reminders: false, medicalConditions: 'fixture health notes', favoriteColor: 'blue' }).expect(200);
  await api.put(`${prefix}/users/profile`).set('Authorization', auth)
    .send({ maxBench: 80, heartRate: 63, emailVerified: true, isActive: false, preferences: { units: 'metric' } }).expect(200);
  await api.put(`${prefix}/auth/profile`).set('Authorization', auth).send({ height: { value: 12 } }).expect(400);
  await api.get(`${prefix}/users/preferences`).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.equal(body.data.preferences.goal, 'Strength');
    assert.equal(body.data.preferences.reminders, false);
    assert.equal(body.data.preferences.preferences.favoriteColor, 'blue');
    assert.equal(body.data.preferences.preferences.units, 'metric');
  });
  await api.get(`${prefix}/users/stats`).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.equal(body.data.user.maxBench, 80);
    assert.equal(body.data.user.heartRate, 63);
    assert.equal(body.data.user.emailVerified, false);
    assert.equal(body.data.user.isActive, true);
  });
  const profilePath = `${prefix}/users/profile/${data.user._id}`;
  await api.get(profilePath).set('Authorization', bearer(other.token)).expect(200).expect(({ body }) => {
    for (const field of ['email', 'medicalConditions', 'preferences', 'password', 'googleSubject']) {
      assert.equal(Object.hasOwn(body.data.user, field), false);
    }
  });
  await api.put(`${prefix}/auth/profile`).set('Authorization', auth).send({ privacySettings: 'private' }).expect(200);
  await api.get(profilePath).expect(404);
  await api.get(profilePath).set('Authorization', auth).expect(200);
  await api.post(`${prefix}/contact`).send({ name: ' ', email: 'fixture@example.test', subject: 'Fixture', message: 'Fixture' }).expect(400);
});

test('verified Google subjects survive retries and never adopt an email-only account', async () => {
  const { createPostgresApp } = await import('../postgres/app.js');
  const config = {
    clientId: 'google-fixture-client', clientSecret: 'fixture-only-client-secret',
    redirectUri: 'http://localhost:5000/api/v1/auth/google/callback',
    frontendUrl: 'http://localhost:5173', jwtSecret: process.env.JWT_SECRET,
  };
  const identities = new Map();
  const client = request(createPostgresApp({ google: {
    getConfig: () => config,
    exchange: async ({ code }) => identities.get(code),
  } }));
  async function google(profile) {
    const flow = 'a'.repeat(43);
    const start = await client.get(`${prefix}/auth/google/start`).query({ flow }).expect(302);
    const params = new URL(start.headers.location).searchParams;
    const code = crypto.randomUUID();
    identities.set(code, { ...profile, email_verified: true, nonce: params.get('nonce') });
    const result = await client.get(`${prefix}/auth/google/callback`).query({ code, state: params.get('state') })
      .set('Cookie', start.headers['set-cookie'][0].split(';')[0]).expect(302);
    const redirect = new URL(result.headers.location);
    assert.equal(redirect.origin, config.frontendUrl);
    assert.equal(redirect.pathname, '/login');
    assert.equal(redirect.search, '');
    const returned = new URLSearchParams(redirect.hash.slice(1));
    assert.equal(returned.get('flow'), flow);
    return returned;
  }

  const identity = { sub: crypto.randomUUID(), email: credentials().email, given_name: 'Google Fixture' };
  const sessions = await Promise.all([google(identity), google(identity)]);
  const users = await Promise.all(sessions.map(async session => {
    assert.ok(session.get('google_token'));
    const { body } = await client.get(`${prefix}/auth/me`).set('Authorization', bearer(session.get('google_token'))).expect(200);
    assert.equal(body.data.user.emailVerified, true);
    assert.ok(!('googleSubject' in body.data.user));
    return body.data.user;
  }));
  assert.equal(users[0]._id, users[1]._id);
  const { rows } = await inspect.query('SELECT google_subject, password_hash FROM fitlife.users WHERE email = $1', [identity.email]);
  assert.deepEqual(rows, [{ google_subject: identity.sub, password_hash: null }]);
  const account = credentials();
  await register(account).expect(201);
  const conflict = await google({ ...identity, sub: crypto.randomUUID(), email: account.email.toUpperCase() });
  assert.equal(conflict.get('google_error'), 'sign-in-failed');
  assert.equal(conflict.has('google_token'), false);
  const repeat = await google({ ...identity, email: account.email });
  assert.ok(repeat.get('google_token'), 'known Google subject should win over changed email claims');
  await api.post(`${prefix}/auth/login`).send({ email: identity.email, password: account.password }).expect(401);
});

test('readiness and writes fail without leaking connection details; liveness stays up', async () => {
  const { createPostgresApp } = await import('../postgres/app.js');
  // Hold an ephemeral loopback port without speaking PostgreSQL.
  const target = createServer(socket => socket.destroy());
  await new Promise((resolve, reject) => target.once('error', reject).listen(0, '127.0.0.1', resolve));
  const unavailable = new URL(url);
  unavailable.port = target.address().port;
  const db = createDatabase(unavailable.href);
  try {
    const client = request(createPostgresApp({ db }));
    await client.get('/api/health').expect(200);
    await client.get('/api/health/db').expect(503).expect({ success: false, database: 'postgresql', status: 'unavailable' });
    await client.post(`${prefix}/contact`).send({ name: 'Fixture', email: 'fixture@example.test', subject: 'Fixture', message: 'Fixture' })
      .expect(503).expect({ success: false, error: 'Database service is currently unavailable. Please try again later.' });
  } finally {
    await db.close();
    await new Promise(resolve => target.close(resolve));
  }
});

test('the core preview refuses production startup and does not mount Mongo workloads', async () => {
  const production = spawnSync(process.execPath, ['server-postgres.js'], {
    cwd: new URL('../', import.meta.url), env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8',
  });
  assert.equal(production.status, 1);
  assert.match(production.stderr, /preview is disabled outside local development and tests/);
  for (const workload of ['workouts', 'nutrition', 'ai-assistant', 'fitness-advice', 'testimonials']) {
    await api.get(`${prefix}/${workload}`).expect(404);
  }
});

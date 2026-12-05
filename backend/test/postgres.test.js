import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import request from 'supertest';

// The integration command requires an explicitly dedicated, disposable database.
const url = new URL(process.env.FITLIFE_TEST_DATABASE_URL);
assert.equal(url.pathname, '/fitlife_test');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
process.env.DATABASE_URL = url.href;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-fixture-signing-key-not-for-production';
const { closeDatabase, migrate } = await import('../config/database.js');
after(async () => closeDatabase?.());

// Rollout gate: don't start the legacy server or connect to MongoDB before the
// PostgreSQL runtime replaces it. The separate schema suite can run today.
test('fresh PostgreSQL supports health, email sessions, private profiles and contact', async () => {
  assert.equal(typeof migrate, 'function', 'PostgreSQL migration entry point is missing');
  const { default: app } = await import('../server.js');
  await migrate();
  await migrate();
  await request(app).get('/api/health/db').expect(200).expect(({body}) => {
    assert.equal(body.database, 'postgresql');
    assert.equal(body.status, 'ready');
  });
  const api = request(app);
  const stamp = crypto.randomUUID();
  const credentials = { email: `${stamp}@example.test`, password: 'fixture-only-password' };
  const { body: registration } = await api.post('/api/v1/auth/register').send({ firstName: 'Fixture', ...credentials }).expect(201);
  const { body: login } = await api.post('/api/v1/auth/login').send(credentials).expect(200);
  assert.equal(registration.data.user._id, login.data.user._id);
  assert.ok(!('password' in login.data.user));
  const auth = `Bearer ${login.data.token}`;
  await api.put('/api/v1/auth/profile').set('Authorization', auth).send({ firstName: 'Updated' }).expect(200);
  await api.get('/api/v1/auth/me').set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.equal(body.data.user.firstName, 'Updated');
  });
  await api.get(`/api/v1/users/profile/${login.data.user._id}`).set('Authorization', auth).expect(200);
  const { body: contact } = await api.post('/api/v1/contact').send({ name: 'Fixture', email: credentials.email, subject: 'Fixture subject', message: 'Fixture message' }).expect(201);
  assert.ok(contact.data._id);
});

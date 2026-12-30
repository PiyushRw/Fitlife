import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createPostgresApp } from '../postgres/app.js';
import { accounts } from '../postgres/accounts.js';
import { createDatabase, migrate } from '../postgres/database.js';
import { listen } from './app-server.js';

const url = new URL(process.env.FITLIFE_TEST_DATABASE_URL);
assert.equal(url.pathname, '/fitlife_test');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
const secret = 'disposable-admin-test-secret-not-for-production';
process.env.JWT_SECRET = secret;
process.env.RATE_LIMIT_MAX_REQUESTS = '500';
const db = createDatabase(url.href);
const api = await listen(createPostgresApp({ db }));
const email = () => `${crypto.randomUUID()}@example.test`;
const subject = crypto.randomUUID();
let admin, peer, customer, google, contactId, unrelatedCustomer;
const session = (id, claims = {}) => `Bearer ${jwt.sign({ id, ...claims }, secret, { algorithm: 'HS256' })}`;
const auth = (operation, id = admin) => operation.set('Authorization', session(id));
const summary = () => auth(api.get('/api/v1/admin/summary'));
const users = () => auth(api.get('/api/v1/admin/users'));
const audit = () => auth(api.get('/api/v1/admin/audit'));
const status = (id, isActive) => auth(api.patch(`/api/v1/admin/users/${id}/status`)).send({ isActive });
const register = input => api.post('/api/v1/auth/register').send({ firstName: 'Fixture', email: email(), password: 'fixture-only-password', ...input }).expect(201);

before(async () => {
  await migrate(url.href);
  const result = await db.query(`INSERT INTO fitlife.users (email, first_name, password_hash, is_admin) VALUES
    ($1, 'Operator', 'fixture', true), ($2, 'Peer', 'fixture', true), ($3, 'Member', 'fixture', false) RETURNING id`, [email(), email(), email()]);
  [admin, peer, customer] = result.rows.map(row => row.id);
  google = (await accounts(db).google({ sub: subject, email: email() })).id;
});

after(async () => {
  try {
    const ids = [admin, peer, customer, google, unrelatedCustomer].filter(Boolean);
    if (ids.length) {
      if ((await db.query("SELECT to_regclass('fitlife.admin_audit') AS audit")).rows[0].audit) {
        await db.query('DELETE FROM fitlife.admin_audit WHERE actor_id = ANY($1::uuid[])', [ids]);
      }
      await db.query('DELETE FROM fitlife.users WHERE id = ANY($1::uuid[])', [ids]);
    }
    if (contactId) await db.query('DELETE FROM fitlife.contact_messages WHERE id = $1', [contactId]);
  } finally { await api.close(); await db.close(); }
});

test('admin endpoints require an active database administrator, not a JWT role', async () => {
  for (const path of ['/summary', '/users', '/audit']) {
    await api.get(`/api/v1/admin${path}`).expect(401);
    await api.get(`/api/v1/admin${path}`).set('Authorization', session(customer, {isAdmin: true, role: 'admin'})).expect(403);
  }
  await api.patch(`/api/v1/admin/users/${google}/status`).send({isActive: false}).expect(401);
  await auth(api.patch(`/api/v1/admin/users/${google}/status`), customer).send({isActive: false}).expect(403);
  await db.query('UPDATE fitlife.users SET is_admin = false WHERE id = $1', [peer]);
  try { await auth(api.get('/api/v1/admin/users'), peer).expect(403); }
  finally { await db.query('UPDATE fitlife.users SET is_admin = true WHERE id = $1', [peer]); }
});

test('register and profile writes cannot grant roles; public profiles omit the flag', async () => {
  const response = await register({ isAdmin: true, is_admin: true, role: 'admin', isActive: false });
  const { user, token } = response.body.data;
  unrelatedCustomer = user.id;
  assert.equal(user.isAdmin, false);
  assert.equal(user.isActive, true);
  for (const path of ['/auth/profile', '/users/profile']) {
    const result = await api.put(`/api/v1${path}`).set('Authorization', `Bearer ${token}`).send({ isAdmin: true, is_admin: true, role: 'admin' }).expect(200);
    assert.equal(result.body.data.user.isAdmin, false);
  }
  await api.get('/api/v1/admin/summary').set('Authorization', `Bearer ${token}`).expect(403);
  const self = await auth(api.get('/api/v1/auth/me')).expect(200);
  assert.equal(self.body.data.user.isAdmin, true);
  const publicProfile = await api.get(`/api/v1/users/profile/${admin}`).expect(200);
  assert.equal('isAdmin' in publicProfile.body.data.user, false);
});

test('summary counts real records and account listings omit credentials and private profiles', async () => {
  const beforeCounts = (await summary().expect(200)).body.data;
  const contact = await api.post('/api/v1/contact').send({ name: 'Fixture', email: email(), subject: 'Fixture', message: 'Test' }).expect(201);
  contactId = contact.body.data._id;
  const { body } = await summary().expect(200);
  assert.equal(body.data.contactMessages, beforeCounts.contactMessages + 1);
  assert.ok(body.data.users >= 4);
  assert.equal(body.data.activeUsers + body.data.disabledUsers, body.data.users);
  const { users: rows, total } = (await users().expect(200)).body.data;
  assert.equal(total, body.data.users);
  const row = rows.find(user => user.id === admin);
  assert.equal(row.isAdmin, true);
  assert.deepEqual(Object.keys(row).sort(), ['createdAt','email','firstName','id','isActive','isAdmin','lastLogin','lastName'].sort());
  const secondPage = await auth(api.get('/api/v1/admin/users?limit=1&offset=1')).expect(200);
  assert.deepEqual(secondPage.body.data.users, rows.slice(1, 2));
});

test('only boolean customer status changes are accepted; admin targets cannot be modified', async () => {
  await status(admin, false).expect(403);
  await status(peer, false).expect(403);
  await status(peer, true).expect(403);
  await status(crypto.randomUUID(), false).expect(404);
  await status('invalid', false).expect(400);
  await status(customer, 'false').expect(400);
  await auth(api.patch(`/api/v1/admin/users/${customer}/status`)).send({isActive: false, isAdmin: true}).expect(400);
});

test('status and audit commit together; disabled sessions and Google reconnect are refused', async () => {
  await status(google, false).expect(200);
  await status(google, false).expect(200); // retried request is a no-op
  await auth(api.get('/api/v1/auth/me'), google).expect(401);
  assert.ok(!(await accounts(db).google({ sub: subject, email: email() })));
  const disabled = (await audit().expect(200)).body.data.events.filter(row => row.targetId === google);
  assert.deepEqual(disabled.map(({ actorId, beforeActive, afterActive }) => ({ actorId, beforeActive, afterActive })), [
    { actorId: admin, beforeActive: true, afterActive: false },
  ]);
  assert.equal((await summary().expect(200)).body.data.disabledUsers, 1);
  await status(google, true).expect(200);
  await auth(api.get('/api/v1/auth/me'), google).expect(200);
  assert.equal((await accounts(db).google({ sub: subject, email: email() })).id, google);
  const events = (await audit().expect(200)).body.data.events.filter(row => row.targetId === google);
  assert.deepEqual(events.map(event => event.afterActive), [true, false]);
});

test('failed audit insert rolls back the account status change', async () => {
  await db.query('ALTER TABLE fitlife.admin_audit ADD CONSTRAINT fixture_reject_audit CHECK (false) NOT VALID');
  try {
    await status(customer, false).expect(503);
    await auth(api.get('/api/v1/auth/me'), customer).expect(200);
    const { rows } = await db.query('SELECT id FROM fitlife.admin_audit WHERE target_id = $1', [customer]);
    assert.equal(rows.length, 0);
  } finally { await db.query('ALTER TABLE fitlife.admin_audit DROP CONSTRAINT fixture_reject_audit'); }
});

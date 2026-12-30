import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import pg from 'pg';
import request from 'supertest';
import { createPostgresApp } from '../postgres/app.js';
import { migrate } from '../config/postgres.js';
import { listen } from './app-server.js';

const url = new URL(process.env.FITLIFE_TEST_DATABASE_URL);
assert.equal(url.pathname, '/fitlife_test');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
process.env.JWT_SECRET = 'integration-fixture-signing-key-not-for-production';
const pool = new pg.Pool({ connectionString: url.href });
const api = await listen(createPostgresApp({ db: pool, youtube: { key: '' } }));
const root = '/api/v1/workouts/form-coach/sessions';
const migration = '202612060004_form_coach.sql';
const ids = [];
const metrics = { reps: 5, incompleteReps: 1, issueReps: 2, sets: 1, holdSeconds: 0, issues: { 'knees cave in': 2 } };
const payload = { durationSeconds: 90, exercises: { squat: metrics, plank: { ...metrics, reps: 0, incompleteReps: 0, issueReps: 0, holdSeconds: 27.5, issues: {} } } };
const register = async () => {
  const { body: { data } } = await api.post('/api/v1/auth/register').send({ firstName: 'Coach',
    email: `${crypto.randomUUID()}@example.test`, password: 'fixture-only-password' }).expect(201);
  ids.push(data.user.id);
  return data;
};
const auth = account => `Bearer ${account.token}`;

before(async () => { await migrate(url.href); });
after(async () => {
  try { if (ids.length) await pool.query('DELETE FROM fitlife.users WHERE id = ANY($1::uuid[])', [ids]); }
  finally { await api.close(); await pool.end(); }
});

test('session writes and newest-first bounded reads use only the authenticated owner', async () => {
  await api.get(root).expect(401);
  await api.post(root).send(payload).expect(401);
  const owner = await register();
  const peer = await register();
  const write = input => api.post(root).set('Authorization', auth(owner)).send(input);
  const first = (await write(payload).expect(201).expect('Cache-Control', 'no-store')).body.data;
  assert.match(first.id, /^[0-9a-f-]{36}$/);
  assert.ok(Number.isFinite(Date.parse(first.createdAt)));
  assert.deepEqual(first, { id: first.id, createdAt: first.createdAt, ...payload });
  const { rows: [stored] } = await pool.query('SELECT user_id, exercises FROM fitlife.form_coach_sessions WHERE id = $1', [first.id]);
  assert.deepEqual(stored, { user_id: owner.user.id, exercises: payload.exercises });
  const latest = (await write({ ...payload, durationSeconds: 91 }).expect(201)).body.data;
  await api.get(root).set('Authorization', auth(owner)).expect(200)
    .expect(({ body }) => assert.deepEqual(body, { success: true, data: [latest, first] }));
  const when=new Date(first.createdAt);
  const period=`${root}/period?start=${Date.UTC(when.getUTCFullYear(),when.getUTCMonth(),1)}&end=${Date.UTC(when.getUTCFullYear(),when.getUTCMonth()+1,1)}`;
  const report=(await api.get(period).set('Authorization',auth(owner)).expect(200)).body.data;
  assert.equal(report.sessions,2);
  assert.equal(report.exercises.squat.reps,10);
  await api.get(`${root}/period?start=4&end=3`).set('Authorization',auth(owner)).expect(400);
  await api.get(`${root}?limit=1&offset=1`).set('Authorization', auth(owner)).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data, [first]));
  await api.get(`${root}?limit=51`).set('Authorization', auth(owner)).expect(400);
  await api.get(`${root}?userId=${owner.user.id}`).set('Authorization', auth(peer)).expect(400);
  await api.get(root).set('Authorization', auth(peer)).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data, []));
  await pool.query('DELETE FROM fitlife.users WHERE id = $1', [owner.user.id]);
  assert.equal((await pool.query('SELECT id FROM fitlife.form_coach_sessions WHERE id = $1', [first.id])).rowCount, 0);
  await api.get(root).set('Authorization', auth(owner)).expect(401);
});

test('session validation refuses landmarks, foreign fields and unbounded metrics before storage', async () => {
  const owner = await register();
  const post = () => api.post(root).set('Authorization', auth(owner));
  const withSquat = patch => ({ ...payload, exercises: { squat: { ...metrics, ...patch } } });
  for (const invalid of [
    { ...payload, userId: owner.user.id }, { ...payload, landmarks: [{ x: 0.5 }] },
    { ...payload, durationSeconds: 14401 }, { ...payload, exercises: {} }, { ...payload, exercises: { running: metrics } },
    withSquat({ landmarks: [1, 2] }), withSquat({ reps: '5' }), withSquat({ incompleteReps: -1 }),
    withSquat({ holdSeconds: 10000 }), withSquat({ issues: { slump: { x: 0.5 } } }),
    withSquat({ issues: { slump: 2001 } }), withSquat({ issues: { ['a'.repeat(81)]: 1 } }),
    withSquat({ issues: Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`cue ${i}`, 1])) }),
  ]) await post().send(invalid).expect(400);
  await post().type('application/x-www-form-urlencoded').send('durationSeconds=5').expect(415);
  await post().type('application/json').send(JSON.stringify(payload) + ' '.repeat(17000)).expect(413);
  await api.get(root).set('Authorization', auth(owner)).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data, []));
});

test('readiness requires coach migration, and RLS grants are scoped to the configured runtime role', async () => {
  await api.get('/api/health/db').expect(200);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const localApi = request(createPostgresApp({ db: client, youtube: { key: '' } }));
    await client.query('DELETE FROM fitlife.schema_migrations WHERE filename = $1', [migration]);
    await localApi.get('/api/health/db').expect(503);
    await client.query('ROLLBACK');
    const owner = await register();
    const { body: { data } } = await api.post(root).set('Authorization', auth(owner)).send(payload).expect(201);
    await client.query('BEGIN');
    await client.query(`CREATE ROLE coach_fixture_runtime NOLOGIN;
      GRANT USAGE ON SCHEMA fitlife TO coach_fixture_runtime;
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA fitlife TO coach_fixture_runtime;
      REVOKE INSERT, UPDATE, DELETE ON fitlife.form_coach_sessions FROM coach_fixture_runtime;
      CREATE POLICY coach_fixture_ledger_select ON fitlife.schema_migrations FOR SELECT TO coach_fixture_runtime USING (true);
      SET LOCAL ROLE coach_fixture_runtime`);
    await localApi.get('/api/health/db').expect(503);
    assert.equal((await client.query('SELECT id FROM fitlife.form_coach_sessions WHERE id = $1', [data.id])).rowCount, 0);
    await client.query(`RESET ROLE;
      GRANT INSERT ON fitlife.form_coach_sessions TO coach_fixture_runtime;
      CREATE POLICY form_coach_runtime_select ON fitlife.form_coach_sessions FOR SELECT TO coach_fixture_runtime USING (true);
      CREATE POLICY form_coach_runtime_insert ON fitlife.form_coach_sessions FOR INSERT TO coach_fixture_runtime WITH CHECK (true);
      SET LOCAL ROLE coach_fixture_runtime`);
    await localApi.get('/api/health/db').expect(200);
    assert.equal((await client.query('SELECT id FROM fitlife.form_coach_sessions WHERE id = $1', [data.id])).rowCount, 1);
    assert.equal((await client.query(`INSERT INTO fitlife.form_coach_sessions (user_id, duration_seconds, exercises)
      VALUES ($1, $2, $3) RETURNING id`, [owner.user.id, payload.durationSeconds, payload.exercises])).rowCount, 1);
    await assert.rejects(client.query('DELETE FROM fitlife.form_coach_sessions WHERE id = $1', [data.id]), { code: '42501' });
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
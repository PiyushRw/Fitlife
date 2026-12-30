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
const root = '/api/v1/workouts/journal';
const migration = '202612170001_workout_journals.sql';
const ids = [];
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

const row = { id: 'legacy-1', name: 'Squat', sets: 3, reps: 10, partial: 4, completed: false, exerciseId: null,
  logs: [{ reps: 10, weight: null, source: 'coach', at: 1796630400000 }, { reps: 8, weight: 12.5 }] };
const journal = { day: '2026-12-7', restSeconds: 60, restUntil: null, exercises: [row],
  history: [{ finishedAt: 1796630400000, exercises: [row] }] };
const initial = { revision: 0, journal: null };
const get = user => api.get(root).set('Authorization', auth(user));
const put = user => api.put(root).set('Authorization', auth(user));

test('only active owners can read and replace their snapshot, with atomic revision checks', async () => {
  await api.get(root).expect(401);
  await api.put(root).send({ revision: 0, journal }).expect(401);
  const owner = await register();
  const peer = await register();
  await get(owner).expect(200, { success: true, data: initial });
  const save = revision => put(owner).send({ revision, journal });
  await save(1).expect(409);
  await save(0).expect(200, { success: true, data: { revision: 1, journal } });
  await save(0).expect(409);
  await get(peer).expect(200, { success: true, data: initial });
  await get(peer).query({ userId: owner.user.id }).expect(400);
  await put(peer).send({ revision: 1, journal, userId: owner.user.id }).expect(400);
  const results = await Promise.all([30, 90].map(restSeconds =>
    put(owner).send({ revision: 1, journal: { ...journal, restSeconds } })));
  assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
  const winner = results.findIndex(result => result.status === 200);
  await get(owner).expect('Cache-Control', 'no-store').expect(200, { success: true,
    data: { revision: 2, journal: { ...journal, restSeconds: [30, 90][winner] } } });
  await pool.query('UPDATE fitlife.users SET is_active = false WHERE id = $1', [owner.user.id]);
  await get(owner).expect(401);
  await save(2).expect(401);
  await pool.query('DELETE FROM fitlife.users WHERE id = $1', [owner.user.id]);
  assert.equal((await pool.query('SELECT 1 FROM fitlife.workout_journals WHERE user_id = $1', [owner.user.id])).rowCount, 0);
});

test('invalid or oversized snapshots never create a revision', async () => {
  const owner = await register();
  const withRow = patch => ({ ...journal, exercises: [{ ...row, ...patch }] });
  for (const invalid of [null, { ...journal, token: 'private' }, { ...journal, day: '2026-2-30' },
    { ...journal, restUntil: 'now' }, { ...journal, exercises: Array(101).fill(row) },
    { ...journal, history: Array(101).fill(journal.history[0]) },
    { ...journal, history: [{ ...journal.history[0], exercises: [{ ...row, video: 'data' }] }] },
    withRow({ sets: 21 }), withRow({ sets: 1 }), withRow({ reps: 0 }), withRow({ partial: -1 }),
    withRow({ name: 'data:video/mp4;base64,AAAA' }), withRow({ exerciseId: {} }),
    withRow({ logs: [{ reps: 3, weight: null, landmarks: [] }] }),
    withRow({ logs: [{ reps: 3, weight: 15, source: 'coach' }] }),
    withRow({ logs: [{ reps: 3, weight: '10' }] }), withRow({ completed: 1 }),
  ]) await put(owner).send({ revision: 0, journal: invalid }).expect(400);
  await put(owner).send({ revision: '0', journal }).expect(400);
  await put(owner).type('form').send('revision=0').expect(415);
  await put(owner).type('json').send(JSON.stringify({ revision: 0, journal }) + ' '.repeat(1048576)).expect(413);
  await get(owner).expect(200, { success: true, data: initial });
});

test('journal migration reruns safely and readiness requires its ledger entry', async () => {
  assert.ok((await migrate(url.href)).includes(migration));
  const client = await pool.connect();
  try {
    const localApi = request(createPostgresApp({ db: client }));
    await client.query('BEGIN');
    await localApi.get('/api/health/db').expect(200);
    await client.query('DELETE FROM fitlife.schema_migrations WHERE filename = $1', [migration]);
    await localApi.get('/api/health/db').expect(503);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});

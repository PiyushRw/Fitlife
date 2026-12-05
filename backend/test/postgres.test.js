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
const exerciseNames = [];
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
      await inspect.query('DELETE FROM fitlife.exercises WHERE name = ANY($1)', [exerciseNames]);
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

test('workout lifecycle preserves ordered exercise joins and owner-only private data', async () => {
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: reader } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const root = `${prefix}/workouts`;
  const exerciseInput = { name: `Fixture squat ${crypto.randomUUID()}`, category: 'strength',
    difficulty: 'beginner', equipment: ['bodyweight'], muscleGroups: ['quads'],
    instructions: ['Stand up slowly'], estimatedDuration: 5 };
  exerciseNames.push(exerciseInput.name);
  const { body: { data: exercise } } = await api.post(`${root}/exercises`).set('Authorization', auth)
    .send(exerciseInput).expect(201);
  assert.ok(exercise._id);
  await api.get(`${root}/exercises/${exercise._id}`).expect(200).expect(({ body }) => {
    assert.deepEqual(body.data.instructions, exerciseInput.instructions);
  });
  await api.get(`${root}/exercises`).query({ search: exerciseInput.name, equipment: 'bodyweight', muscleGroups: 'quads' })
    .expect(200).expect(({ body }) => assert.deepEqual(body.data.map(item => item._id), [exercise._id]));

  const draft = { title: 'Private fixture', type: 'strength', difficulty: 'beginner', duration: 20,
    exercises: [{ exercise: exercise._id, reps: 8 }, { exercise: exercise._id, sets: 4, rest: 0 }] };
  const { body: { data: workout } } = await api.post(root).set('Authorization', auth).send(draft).expect(201);
  const path = `${root}/${workout._id}`;
  assert.equal(workout.createdBy, owner.user._id);
  assert.equal(workout.totalExercises, 2);
  assert.equal(workout.totalDuration, 3);
  assert.deepEqual(workout.rating, { average: 0, count: 0 });
  await api.get(path).expect(404);
  await api.get(path).set('Authorization', bearer(reader.token)).expect(404);
  await api.get(`${root}/my/workouts`).set('Authorization', bearer(reader.token))
    .expect(200).expect(({ body }) => assert.equal(body.count, 0));
  await api.get(path).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.deepEqual(body.data.exercises.map(item => [item.exercise._id, item.reps]), [[exercise._id, 8], [exercise._id, 10]]);
    assert.deepEqual(body.data.createdBy, { _id: owner.user._id, firstName: 'Fixture', lastName: '' });
  });

  const missing = crypto.randomUUID();
  await api.post(root).set('Authorization', auth).send({ ...draft, title: 'Missing fixture exercise',
    exercises: [{ exercise: exercise._id }, { exercise: missing }] }).expect(400);
  await api.put(path).set('Authorization', auth).send({ title: 'Uncommitted fixture',
    exercises: [{ exercise: exercise._id }, { exercise: missing }] }).expect(400);
  assert.deepEqual((await inspect.query(`SELECT w.title, array_agg(we.position ORDER BY we.position) AS positions
    FROM fitlife.workouts w JOIN fitlife.workout_exercises we ON we.workout_id = w.id
    WHERE w.user_id = $1 GROUP BY w.id`, [owner.user._id])).rows, [{ title: draft.title, positions: [0, 1] }]);
  assert.equal((await inspect.query('SELECT count(*)::int AS count FROM fitlife.workouts WHERE user_id = $1',
    [owner.user._id])).rows[0].count, 1);

  const tag = crypto.randomUUID();
  await api.put(path).set('Authorization', auth)
    .send({ isPublic: true, tags: [tag], completedCount: 2, exercises: [draft.exercises[1]] }).expect(200);
  await api.get(root).query({ type: 'strength', search: tag, limit: 1 }).expect(200).expect(({ body }) => {
    assert.deepEqual(body.pagination, { page: 1, limit: 1, total: 1, pages: 1 });
    assert.equal(body.data[0]._id, workout._id);
    assert.equal(body.data[0].createdBy._id, owner.user._id);
  });
  await api.get(root).query({ search: tag, limit: 1, page: 2 }).expect(200).expect(({ body }) => {
    assert.equal(body.pagination.total, 1);
    assert.equal(body.count, 0);
  });
  await api.get(path).expect(200).expect(({ body }) => {
    assert.equal(body.data.completedCount, 2);
    assert.equal(body.data.exercises.length, 1);
    assert.equal(body.data.exercises[0].sets, 4);
  });
  await api.get(`${root}/my/workouts`).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.equal(body.count, 1);
    assert.equal(body.data[0].exercises[0].exercise, exercise._id);
  });
  await api.put(path).set('Authorization', bearer(reader.token)).send({ title: 'Reader fixture' }).expect(404);
  await api.delete(path).set('Authorization', bearer(reader.token)).expect(404);
  await Promise.all([2, 3, 5].map((rating, i) => api.post(`${path}/rate`)
    .set('Authorization', i === 0 ? auth : bearer(reader.token)).send({ rating }).expect(200)));
  await api.get(path).expect(200).expect(({ body }) => assert.deepEqual(body.data.rating, { average: 3.3, count: 3 }));
  await api.delete(path).set('Authorization', auth).expect(200);
  await api.get(path).expect(404);
  assert.equal((await inspect.query('SELECT 1 FROM fitlife.workout_exercises WHERE workout_id = $1', [workout._id])).rowCount, 0);
});

test('browser-shaped AI workout saves the template and its catalog exercise together', async () => {
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const root = `${prefix}/workouts`;
  const name = `Fixture plank ${crypto.randomUUID()}`;
  exerciseNames.push(name);
  const input = { userPreferences: { experience: 'Beginner', goals: ['Build Strength'] },
    aiWorkoutData: { exercises: [{ name, sets: 4, reps: 8, rest: 45, notes: 'Fixture note' }] } };
  const { body: { data } } = await api.post(`${root}/ai-generate`).set('Authorization', auth).send(input).expect(201);
  assert.equal(data.exercisesCount, 1);
  assert.equal(data.workout.isTemplate, true);
  assert.equal(data.workout.isPublic, false);
  assert.equal(data.workout.exercises[0].rest, 45);
  const { rows } = await inspect.query(`SELECT e.name, we.details->>'notes' AS notes
     FROM fitlife.workout_exercises we JOIN fitlife.exercises e ON e.id = we.exercise_id WHERE we.workout_id = $1`,
  [data.workout._id]);
  assert.deepEqual(rows, [{ name, notes: 'Fixture note' }]);
  await api.post(`${root}/ai-generate`).set('Authorization', auth).send(input).expect(201);
  assert.equal((await inspect.query('SELECT id FROM fitlife.exercises WHERE name = $1', [name])).rowCount, 1);
});

test('the PostgreSQL preview refuses production startup and does not mount Mongo workloads', async () => {
  const production = spawnSync(process.execPath, ['server-postgres.js'], {
    cwd: new URL('../', import.meta.url), env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8',
  });
  assert.equal(production.status, 1);
  assert.match(production.stderr, /preview is disabled outside local development and tests/);
  for (const workload of ['nutrition/plans', 'ai-assistant/chat-history', 'testimonials']) {
    await api.get(`${prefix}/${workload}`).expect(404);
  }
  await api.post(`${prefix}/fitness-advice/advice`).expect(404);
});

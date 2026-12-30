import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import test, { after, before } from 'node:test';
import pg from 'pg';
import request from 'supertest';
import { listen } from './app-server.js';

// The integration command requires an explicitly dedicated, disposable database.
const url = new URL(process.env.FITLIFE_TEST_DATABASE_URL);
assert.equal(url.pathname, '/fitlife_test');
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname));
process.env.DATABASE_URL = url.href;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-fixture-signing-key-not-for-production';
process.env.RATE_LIMIT_MAX_REQUESTS = '500'; // All scenarios share one loopback IP.
// Empty values also prevent dotenv from loading credentials from a developer's .env.
process.env.GEMINI_API_KEY = '';
process.env.GEMINI_MODEL = '';
process.env.GEMINI_FOOD_MODEL = '';
const { closeDatabase, createDatabase, migrate } = await import('../postgres/database.js');
const inspect = new pg.Pool({ connectionString: url.href });
const emails = [];
const exerciseNames = [];
const publicFoodIds = [];
const mealIds = [];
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

test('companion advice and workout recommendations use owner-scoped history; guest advice is not saved', async () => {
  const { createPostgresApp } = await import('../postgres/app.js');
  const fixture = request(createPostgresApp({ generateAI: async ({ prompt }) => {
    assert.match(prompt, /gentle warm-up/);
    return 'Start with a short walk.';
  } }));
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: peer } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const other = bearer(peer.token);
  const assistant = `${prefix}/ai-assistant`;
  const question = 'What is a gentle warm-up?';
  await fixture.post(`${assistant}/public/fitness-advice`).send({ question }).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.advice, { question, answer: 'Start with a short walk.' }));
  await fixture.post(`${assistant}/fitness-advice`).send({ question }).expect(401);
  await fixture.post(`${assistant}/fitness-advice`).set('Authorization', auth).send({}).expect(400);
  const { body: { data: first } } = await fixture.post(`${assistant}/fitness-advice`).set('Authorization', auth)
    .send({ question, context: { source: 'fixture' } }).expect(201);
  const { body: { data: second } } = await fixture.post(`${prefix}/fitness-advice/advice`).set('Authorization', auth)
    .send({ question }).expect(201);
  assert.equal(second.userProfile.fitnessLevel, 'beginner');
  assert.ok(second.advice.tips.length);
  const { body: { data: workout } } = await fixture.post(`${assistant}/workout-recommendation`).set('Authorization', auth)
    .send({ fitnessGoals: ['strength'], fitnessLevel: 'beginner', availableTime: 25 }).expect(201);
  assert.equal(workout.recommendation.duration, 25);
  await fixture.get(`${assistant}/workout-recommendation`).set('Authorization', auth).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.map(row => row._id), [workout.chatId]));
  await fixture.get(`${assistant}/fitness-advice`).set('Authorization', auth).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.map(row => row._id), [second.chatId, first.chatId]));
  await fixture.get(`${assistant}/chat-history`).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.deepEqual(body.data.map(row => row._id), [first.chatId, second.chatId, workout.chatId]);
    assert.deepEqual(body.data[0].metadata, { context: { source: 'fixture' } });
    assert.equal(body.data[0].userId, owner.user.id);
  });
  await fixture.post(`${prefix}/fitness-advice/advice`).set('Authorization', other).send({ question }).expect(201);
  await fixture.delete(`${assistant}/chat-history`).set('Authorization', auth).expect(200)
    .expect(({ body }) => assert.equal(body.deletedCount, 3));
  await fixture.get(`${assistant}/chat-history`).set('Authorization', other).expect(200)
    .expect(({ body }) => assert.equal(body.data.length, 1));
});

test('generated nutrition persists a private ordered plan and recommendation history', async () => {
  const { createPostgresApp } = await import('../postgres/app.js');
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: peer } } = await register(credentials()).expect(201);
  const endpoint = `${prefix}/ai-assistant/nutrition-recommendation`;
  const input = { goal: 'maintenance', targetCalories: 2100, mealCount: 2, selectedDays: 2, dietaryRestrictions: ['vegetarian'] };
  const day = n => Object.fromEntries(['breakfast', 'lunch'].map(slot => [slot, {
    name: `Fixture ${slot} ${n}`, foods: [{ name: n > 2 ? 'Fixture barley' : 'Oats', quantity: 1, unit: 'cup', calories: 150 }],
    totalCalories: 180, protein: 12, carbs: 25, fats: 5, instructions: 'Stir and serve.',
  }]));
  let generated = { macroSplit: { protein: 30, carbohydrates: 40, fats: 30 }, dailyPlans: { day2: day(2), day1: day(1) } };
  const fixture = request(createPostgresApp({ generateAI: async ({ prompt, json }) => {
    assert.equal(json, true);
    assert.match(prompt, /vegetarian/);
    return generated;
  } }));
  const auth = bearer(owner.token);
  const post = () => fixture.post(endpoint).set('Authorization', auth).send(input);
  await fixture.post(endpoint).send(input).expect(401);
  await fixture.post(endpoint).set('Authorization', auth).send({ ...input, selectedDays: 8 }).expect(400);
  const { body: { data } } = await post().expect(201);
  mealIds.push(...data.createdMeals.map(meal => meal.id));
  assert.equal(data.recommendation.targetCalories, 2100);
  assert.deepEqual(data.createdMeals.map(meal => meal.name), ['Fixture breakfast 1', 'Fixture lunch 1', 'Fixture breakfast 2', 'Fixture lunch 2']);
  const plan = `${prefix}/nutrition/plans/${data.nutritionPlanId}`;
  await fixture.get(plan).set('Authorization', bearer(peer.token)).expect(404);
  await fixture.get(plan).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.deepEqual(body.data.meals.map(group => group.day), [1, 2]);
    assert.equal(body.data.meals[1].meals[0].foods[0].food.name, 'Oats');
  });
  await fixture.get(endpoint).set('Authorization', auth).expect(200)
    .expect(({ body }) => assert.equal(body.data[0].metadata.nutritionPlanId, data.nutritionPlanId));
  await fixture.get(endpoint).set('Authorization', bearer(peer.token)).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data, []));
  generated = { ...generated, dailyPlans: { day1: day(1) } };
  await post().expect(502);
  const counts = async () => (await inspect.query(`SELECT
    (SELECT count(*)::int FROM fitlife.meals WHERE user_id = $1) AS meals,
    (SELECT count(*)::int FROM fitlife.food_items WHERE user_id = $1) AS foods,
    (SELECT count(*)::int FROM fitlife.nutrition_plans WHERE user_id = $1) AS plans,
    (SELECT count(*)::int FROM fitlife.chats WHERE user_id = $1) AS chats`, [owner.user.id])).rows[0];
  const expected = { meals: 4, foods: 1, plans: 1, chats: 1 };
  assert.deepEqual(await counts(), expected);

  const db = createDatabase(url.href);
  try {
    const rollback = request(createPostgresApp({ db: {
      query: db.query,
      transaction: work => db.transaction(async client => {
        await work(client);
        // Simulate a late database failure after real plan, meal, food and chat writes.
        await client.query('SELECT 1 / 0');
      }),
    }, generateAI: async () => ({ ...generated, dailyPlans: { day1: day(3), day2: day(4) } }) }));
    await rollback.post(endpoint).set('Authorization', auth).send(input).expect(503);
    assert.deepEqual(await counts(), expected);
  } finally {
    await db.close();
  }
});

test('testimonials preserve approved listing, counts, owner listings and admin moderation', async () => {
  const endpoint = `${prefix}/testimonials`;
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: moderator } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const admin = bearer(moderator.token);
  await api.get(endpoint).expect(200).expect(({ body }) => {
    assert.equal(body.results, 3);
    assert.equal(body.total, 3);
    assert.equal(body.isDefault, true);
  });
  const input = { content: 'The fitness journal helped.', rating: 4.5, name: 'Fixture member', role: 'Runner' };
  await api.post(endpoint).send(input).expect(401);
  await api.post(endpoint).set('Authorization', auth).send({ ...input, rating: 6 }).expect(400);
  const { body: { data: { testimonial } } } = await api.post(endpoint).set('Authorization', auth).send(input).expect(201);
  assert.equal(testimonial.status, 'approved');
  assert.equal(testimonial.user, owner.user.id);
  const item = `${endpoint}/${testimonial._id}`;
  await api.get(item).expect(401);
  await api.get(item).set('Authorization', auth).expect(403);
  await api.patch(item).set('Authorization', auth).send({ status: 'rejected' }).expect(403);
  await api.delete(item).set('Authorization', auth).expect(403);
  await inspect.query('UPDATE fitlife.users SET is_admin = true WHERE id = $1', [moderator.user.id]);
  await api.get(item).set('Authorization', admin).expect(200);
  await api.patch(item).set('Authorization', admin).send({ status: 'pending' }).expect(200);
  await api.get(`${endpoint}?status=pending`).expect(200).expect(({ body }) => {
    assert.ok(body.data.testimonials.every(row => row.status === 'approved' && row._id !== testimonial._id));
  });
  await api.get(`${endpoint}/my-testimonials`).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.equal(body.results, 1);
    assert.equal(body.data.testimonials[0].status, 'pending');
  });
  await api.get(`${endpoint}/my-testimonials`).set('Authorization', admin).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.testimonials, []));
  await api.patch(item).set('Authorization', admin).send({ status: 'approved' }).expect(200);
  for (let i = 0; i < 3; i++) await api.post(endpoint).set('Authorization', auth).send(input).expect(201);
  await api.get(`${endpoint}?rating=4.5`).expect(200).expect(({ body }) => {
    assert.equal(body.results, 3);
    assert.equal(body.total, 4);
    assert.equal(body.isDefault, false);
  });
  await api.delete(item).set('Authorization', admin).expect(204);
  await api.get(item).set('Authorization', admin).expect(404);
});

test('browser workout AI uses narrow application routes with the injected provider', async () => {
  const { createPostgresApp } = await import('../postgres/app.js');
  const calls = [];
  const fixture = request(createPostgresApp({ generateAI: async task => {
    calls.push(task);
    if (task.image) return { exerciseIdentified: 'Squat', formAnalysis: 'Steady stance.' };
    const exercises = [{ name: 'Chair squat', instructions: 'Sit back slowly.' }];
    return task.prompt.includes('personalized workout') ? { workoutPlan: { overview: {}, exercises } } : { exercises };
  } }));
  const root = `${prefix}/ai-assistant/public`;
  await fixture.post(`${root}/workout-photo`).send({ imageBase64: 'not an image' }).expect(400);
  assert.equal(calls.length, 0);
  await fixture.post(`${root}/workout-photo`).send({ imageBase64: Buffer.from('89504e470d0a1a0a', 'hex').toString('base64') })
    .expect(200).expect(({ body }) => assert.equal(body.data.exerciseIdentified, 'Squat'));
  assert.equal(calls[0].image.mimeType, 'image/png');
  await fixture.post(`${root}/workout-plan`).send({ goals: ['Strength'] }).expect(200)
    .expect(({ body }) => assert.equal(body.data.workoutPlan.exercises[0].name, 'Chair squat'));
  await fixture.post(`${root}/exercise-recommendations`).send({ muscleGroup: 'legs' }).expect(200)
    .expect(({ body }) => assert.equal(body.data.exercises[0].name, 'Chair squat'));
  const failed = request(createPostgresApp({ generateAI: async () => { throw new Error('fixture provider detail'); } }));
  await failed.post(`${root}/fitness-advice`).send({ question: 'How do I warm up?' }).expect(502)
    .expect(({ body }) => assert.deepEqual(body, { success: false, error: 'AI generation is unavailable' }));
  await api.post(`${root}/fitness-advice`).send({ question: 'How do I warm up?' }).expect(503);
});

before(async () => {
  assert.equal(typeof migrate, 'function', 'PostgreSQL migration entry point is missing');
  const { default: app } = await import('../server-postgres.js');
  await migrate();
  await migrate();
  migrated = true;
  api = await listen(app);
});

after(async () => {
  try {
    if (migrated) {
      await inspect.query('DELETE FROM fitlife.contact_messages WHERE email = ANY($1)', [emails]);
      await inspect.query('DELETE FROM fitlife.meals WHERE id = ANY($1)', [mealIds]);
      await inspect.query('DELETE FROM fitlife.users WHERE email = ANY($1)', [emails]);
      await inspect.query('DELETE FROM fitlife.food_items WHERE id = ANY($1)', [publicFoodIds]);
      await inspect.query('DELETE FROM fitlife.exercises WHERE name = ANY($1)', [exerciseNames]);
    }
  } finally {
    await api?.close();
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
    const start = await client.get(`${prefix}/auth/google/start`).set('Host', 'localhost:5000').query({ flow }).expect(302);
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

const nutrition = `${prefix}/nutrition`;

test('nutrition plans expose ordered meals only to owners and roll back unavailable references', async () => {
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: other } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const reader = bearer(other.token);
  await api.get(`${nutrition}/latest-ai-plan`).set('Authorization', auth).expect(200)
    .expect(({ body }) => assert.equal(body.data, null));
  const draft = { title: `Fixture plan ${crypto.randomUUID()}`, goal: 'health', targetCalories: 2000 };
  const { rows: [first, second, foreign] } = await inspect.query(`INSERT INTO fitlife.meals (user_id, name, type)
    VALUES ($1, 'Fixture oats', 'breakfast'), ($1, 'Fixture toast', 'breakfast'), ($2, 'Other fixture', 'snack') RETURNING id`,
  [owner.user.id, other.user.id]);
  mealIds.push(first.id, second.id, foreign.id);
  for (const unavailable of [foreign.id, crypto.randomUUID()]) {
    await api.post(`${nutrition}/plans`).set('Authorization', auth)
      .send({ ...draft, meals: [{ day: 1, meals: [first.id, unavailable] }] }).expect(400);
  }
  assert.equal((await inspect.query('SELECT id FROM fitlife.nutrition_plans WHERE user_id = $1', [owner.user.id])).rowCount, 0);
  const { body: { data: privatePlan } } = await api.post(`${nutrition}/save-ai-plan`).set('Authorization', auth)
    .send({ ...draft, title: 'AI fixture', isPublic: true }).expect(201);
  await api.get(`${nutrition}/plans/${privatePlan._id}`).expect(404);
  await api.get(`${nutrition}/plans/${privatePlan._id}`).set('Authorization', reader).expect(404);
  await api.get(`${nutrition}/ai-plans`).set('Authorization', auth).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.map(item => item._id), [privatePlan._id]));
  const days = [{ day: 3, meals: [second.id, first.id, second.id] }, { day: 2, meals: [] }];
  const { body: { data: plan } } = await api.post(`${nutrition}/plans`).set('Authorization', auth)
    .send({ ...draft, isPublic: true, meals: days }).expect(201);
  assert.deepEqual(plan.meals, days);
  const path = `${nutrition}/plans/${plan._id}`;
  await api.get(`${nutrition}/plans`).query({ search: draft.title.toUpperCase(), goal: 'health', page: 2, limit: 1 })
    .expect(200).expect(({ body }) => assert.deepEqual([body.count, body.pagination.total], [0, 1]));
  await api.get(`${nutrition}/plans`).query({ search: draft.title, goal: 'health' }).expect(200).expect(({ body }) => {
    assert.deepEqual(body.data.map(item => item._id), [plan._id]);
    assert.equal(Object.hasOwn(body.data[0], 'meals'), false);
  });
  for (const authorization of [undefined, reader]) {
    const get = api.get(path);
    await (authorization ? get.set('Authorization', authorization) : get).expect(200).expect(({ body }) => {
      assert.equal(Object.hasOwn(body.data, 'meals'), false);
      assert.deepEqual(body.data.createdBy, { _id: owner.user.id, firstName: 'Fixture', lastName: '' });
    });
  }
  for (const route of [path, `${nutrition}/latest-ai-plan`]) {
    await api.get(route).set('Authorization', auth).expect(200).expect(({ body }) => {
      assert.deepEqual(body.data.meals.map(day => [day.day, day.meals.map(meal => meal.name)]),
        [[3, ['Fixture toast', 'Fixture oats', 'Fixture toast']], [2, []]]);
    });
  }
  await api.get(`${nutrition}/my-plans`).set('Authorization', reader).expect(200)
    .expect(({ body }) => assert.equal(body.count, 0));
  await api.get(`${nutrition}/plan-history`).set('Authorization', auth).query({ limit: 1 }).expect(200).expect(({ body }) => {
    assert.equal(body.pagination.total, 2);
    assert.deepEqual(body.data[0].meals, days);
  });
  await api.delete(path).set('Authorization', reader).expect(404);
  await api.delete(path).set('Authorization', auth).expect(200);
  await api.get(path).expect(404);
  assert.equal((await inspect.query('SELECT 1 FROM fitlife.nutrition_plan_meals WHERE plan_id = $1', [plan._id])).rowCount, 0);
});

test('nutrition food catalog, analyzed foods and owned meal joins preserve visibility', async () => {
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: other } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const reader = bearer(other.token);
  const marker = crypto.randomUUID();
  const food = { name: `Fixture oats ${marker}`, category: 'grains', nutrients: { calories: 140 }, servingSize: { amount: 40, unit: 'g' } };
  const { rows: [catalog] } = await inspect.query(`INSERT INTO fitlife.food_items (name, category, nutrients, serving_size)
    VALUES ($1, $2, $3, $4) RETURNING id`, [food.name, food.category, food.nutrients, food.servingSize]);
  publicFoodIds.push(catalog.id);
  const { body: { data: custom } } = await api.post(`${nutrition}/foods`).set('Authorization', auth).send(food).expect(201);
  assert.deepEqual([custom.createdBy, custom.isCustom, custom.nutrients.protein], [owner.user.id, true, 0]);
  await api.get(`${nutrition}/foods`).query({ category: 'grains', search: marker }).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.map(item => item._id), [catalog.id]));
  await api.get(`${nutrition}/my-foods`).set('Authorization', reader).query({ search: marker }).expect(200)
    .expect(({ body }) => assert.equal(body.count, 0));
  const { rows: [meal] } = await inspect.query(`INSERT INTO fitlife.meals (user_id, name, type, details)
    VALUES ($1, 'Fixture oats', 'breakfast', '{"notes":"quick fixture"}') RETURNING id`, [owner.user.id]);
  mealIds.push(meal.id);
  await inspect.query(`INSERT INTO fitlife.meal_foods (meal_id, position, food_id, quantity, unit)
    VALUES ($1, 1, $2, 40, 'g'), ($1, 0, $3, 20, 'g')`, [meal.id, catalog.id, custom._id]);
  await api.get(`${nutrition}/my-meals`).set('Authorization', auth).query({ type: 'breakfast', search: 'quick fixture' })
    .expect(200).expect(({ body }) => {
      assert.equal(body.count, 1);
      assert.deepEqual(body.data[0].foods.map(entry => [entry.food._id, entry.quantity, entry.unit]),
        [[custom._id, 20, 'g'], [catalog.id, 40, 'g']]);
    });
  await api.get(`${nutrition}/my-meals`).set('Authorization', reader).expect(200)
    .expect(({ body }) => assert.equal(body.count, 0));
  await api.post(`${nutrition}/plans`).set('Authorization', auth).send({ title: 'Fixture oat plan', goal: 'health',
    targetCalories: 2000, meals: [{ day: 1, meals: [meal.id] }] }).expect(201);
  await api.get(`${nutrition}/latest-ai-plan`).set('Authorization', auth).expect(200).expect(({ body }) => {
    const [mine, shared] = body.data.meals[0].meals[0].foods.map(entry => entry.food);
    assert.deepEqual([mine._id, mine.isCustom, shared._id, shared.isCustom], [custom._id, true, catalog.id, false]);
  });

  const { createPostgresApp } = await import('../postgres/app.js');
  const client = request(createPostgresApp({ analyzeFood: async image => {
    if (image === 'b2F0cw==') return { isFood: true, foodName: 'Fixture photo oats', category: 'grains', calories: 120, protein: 3, confidence: '95%' };
    if (image === 'Ym9vaw==') return { isFood: false };
    throw new Error('fixture provider unavailable');
  } }));
  const analysis = `${nutrition}/analyze-food`;
  await client.post(analysis).set('Authorization', auth).send({}).expect(400);
  await client.post(analysis).set('Authorization', auth).send({ imageBase64: 'Ym9vaw==' }).expect(400);
  await client.post(analysis).set('Authorization', auth).send({ imageBase64: 'cmljZQ==' }).expect(502)
    .expect({ success: false, error: 'Failed to analyze food image' });
  await client.post(analysis).set('Authorization', auth).send({ imageBase64: 'b2F0cw==' }).expect(201)
    .expect(({ body }) => {
      assert.equal(body.data.analysis.isFood, true);
      assert.equal(body.data.foodItem.nutrients.calories, 120);
      assert.ok(body.data.foodItem.id);
    });
  await api.get(`${nutrition}/my-foods`).set('Authorization', auth).query({ category: 'grains' }).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.map(item => item.name), ['Fixture photo oats', food.name]));
  await api.get(`${nutrition}/foods`).query({ search: 'Fixture photo oats' }).expect(200)
    .expect(({ body }) => assert.equal(body.count, 0));
});

test('concurrent nutrition logging and partial targets create one complete daily intake', async () => {
  const { body: { data: owner } } = await register(credentials()).expect(201);
  const { body: { data: other } } = await register(credentials()).expect(201);
  const auth = bearer(owner.token);
  const path = `${nutrition}/daily-intake`;
  const today = `${path}/today`;
  await api.get(today).expect(401);
  await api.get(today).set('Authorization', auth).expect(200).expect(({ body }) => {
    assert.deepEqual(body.data.targetNutrients, { calories: 2000, protein: 150, carbohydrates: 250, fats: 65 });
    assert.deepEqual(body.data.consumedFoods, []);
  });
  const add = (foodName, nutrients) => api.post(`${path}/add-food`).set('Authorization', auth).send({ foodName, nutrients });
  const targets = nutrients => api.put(`${path}/targets`).set('Authorization', auth).send(nutrients);
  await add('Oats', { calories: -1 }).expect(400);
  await targets({ protein: 0 }).expect(400);
  assert.equal((await inspect.query('SELECT 1 FROM fitlife.daily_intakes WHERE user_id = $1', [owner.user.id])).rowCount, 0);
  const logs = Array.from({ length: 8 }, (_, index) => add(`Fixture snack ${index}`, { calories: 50, protein: 2, fiber: 1 }).expect(200));
  const [logged] = await Promise.all([...logs, targets({ protein: 80 }).expect(200), targets({ calories: 1000 }).expect(200)]);
  assert.ok(logged.body.data.dailyIntake.progress);
  await api.get(today).set('Authorization', auth).expect(200).expect(({ body }) => {
    const { totalNutrients, targetNutrients, remaining, progress, consumedFoods } = body.data;
    assert.deepEqual(totalNutrients, { calories: 400, protein: 16, carbohydrates: 0, fats: 0, fiber: 8, sugar: 0, sodium: 0 });
    assert.deepEqual(targetNutrients, { calories: 1000, protein: 80, carbohydrates: 250, fats: 65 });
    assert.equal(progress.calories, 40);
    assert.equal(remaining.protein, 64);
    assert.equal(new Set(consumedFoods.map(item => item._id)).size, 8);
    assert.equal(new Set(consumedFoods.map(item => item.foodName)).size, 8);
    assert.ok(consumedFoods.every(item => item.mealType === 'snack' && Number.isFinite(Date.parse(item.consumedAt))));
  });
  const { rows } = await inspect.query(`SELECT jsonb_array_length(consumed_foods) AS logs
    FROM fitlife.daily_intakes WHERE user_id = $1`, [owner.user.id]);
  assert.deepEqual(rows, [{ logs: 8 }]);
  await api.get(today).set('Authorization', bearer(other.token)).expect(200).expect(({ body }) => {
    assert.equal(body.data.totalNutrients.calories, 0);
    assert.deepEqual(body.data.consumedFoods, []);
  });
  await api.put(`${path}/targets`).set('Authorization', bearer(other.token)).send({ fats: 45 }).expect(200)
    .expect(({ body }) => assert.deepEqual(body.data.targetNutrients, { calories: 2000, protein: 150, carbohydrates: 250, fats: 45 }));
});

test('the PostgreSQL preview refuses production, Vercel and remote configurations', () => {
  for (const [env, message] of [
    [{ NODE_ENV: 'production' }, /preview is disabled outside local development and tests/],
    [{ VERCEL: '1' }, /preview is disabled outside local development and tests/],
    [{ DATABASE_URL: 'postgresql://example.invalid/fitlife_test' }, /requires a loopback DATABASE_URL/],
  ]) {
    const refused = spawnSync(process.execPath, ['server-postgres.js'], {
      cwd: new URL('../', import.meta.url), env: { ...process.env, ...env }, encoding: 'utf8',
    });
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, message);
  }
});

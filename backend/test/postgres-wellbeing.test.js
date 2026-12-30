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
const root = '/api/v1/wellbeing';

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

test('wellbeing uses verified accounts and isolates profile, dated entries and history', async () => {
  const one = await register(), two = await register();
  const day = '2026-12-17';
  const get = who => api.get(root).query({day}).set('Authorization',auth(who));
  const save = body => api.put(root).set('Authorization',auth(one)).send({day,...body});
  await api.get(root).expect(401);
  await save({profile:{age:73,conditions:['hypertension'],reminders:[{label:'Stretch',time:'09:15'}]}}).expect(200);
  await save({entry:{waterMl:200,sleepHours:7.5,completed:['walk']}}).expect(200);
  await save({entry:{waterMl:500},day:'2026-12-15'}).expect(200);
  const {body:{data}} = await get(one).expect(200);
  assert.equal(data.profile.age,73);
  assert.equal(data.history.length,2);
  assert.equal(data.entry.waterMl,200);
  const other = (await get(two)).body.data;
  assert.deepEqual(other.history,[]);
  assert.deepEqual(other.profile,{});
  for (const invalid of [{entry:{waterMl:-1}},{entry:{sleepHours:27}},{profile:{isAdmin:true}},{profile:{reminders:[{label:'test',time:'28:82'}]}},{day:'2026-02-30',entry:{}},{entry:{},userId:two.user.id}]) await save(invalid).expect(400);
  const guide = (user,extra={})=>api.post('/api/v1/guide').set('Authorization',auth(user)).send({question:'Where can I track my water intake?',day,...extra});
  assert.match((await guide(one).expect(200)).body.data.advice.answer,/200 ml/);
  assert.doesNotMatch((await guide(two).expect(200)).body.data.advice.answer,/200 ml/);
  await guide(two,{userId:one.user.id}).expect(400);
  await guide(two,{tools:['delete']}).expect(400);
  await pool.query('UPDATE fitlife.users SET is_active=false WHERE id=$1',[one.user.id]);
  await get(one).expect(401);
  await guide(one).expect(401);
});
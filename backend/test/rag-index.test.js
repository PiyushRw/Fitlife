import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createIndex } from '../rag/index.js';
import { buildSearch, features } from '../rag/embedding.js';

const route = (id, title, role = 'guest') => ({ id, title, text: `${title} guide.`, path: `/${id}`, role, keywords: [] });

async function fixture(t, rows = []) {
  const dir = await mkdtemp(join(tmpdir(), 'fitlife-index-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const save = (name, data) => writeFile(join(dir, `${name}.json`), JSON.stringify(data));
  await save('routes', rows);
  const cache = join(dir, 'cache.json');
  const open = () => createIndex({ directory: dir, cache });
  return { ...open(), save, open, cache };
}

test('incremental refresh reuses unchanged chunks across processes, removes deleted rows and repairs corruption', async t => {
  const a = route('a', 'Cycling'), b = route('b', 'Stretching');
  const f = await fixture(t, [a, b]);
  const first = await f.refreshIndex();
  assert.ok(first.updated >= 2);
  assert.equal((await f.open().refreshIndex()).updated, 0);
  await f.save('routes', [{ ...a, text: 'Learn backstroke.' }]);
  const stats = await f.refreshIndex();
  assert.equal(stats.updated, 1);
  assert.equal(stats.removed, 1);
  assert.equal((await f.retrieve('backstroke'))[0].path, '/a');
  assert.ok(!(await f.retrieve('stretching')).some(hit => hit.path === '/b'));
  await writeFile(f.cache, '{');
  assert.equal((await f.open().refreshIndex()).updated, first.updated - 1);
});

test('roles are isolated before scoring, unknown roles get only guest results', async t => {
  const f = await fixture(t, [route('admin', 'Moderation', 'admin'), route('today', 'Checkins', 'member')]);
  for (const role of ['guest', 'member', 'admin', 'constructor']) {
    assert.equal((await f.retrieve('moderation', { role })).length, Number(role === 'admin'));
    assert.equal((await f.retrieve('checkins', { role })).length, Number(role === 'member'));
  }
});

test('concepts match paraphrases, FAQ and guides rank, unrelated queries abstain', async t => {
  const f = await fixture(t);
  await f.save('senior', [{ id: 'mobility', section: 'balance', title: 'Senior balance', text: 'Practice near a sturdy support.', keywords: [] }]);
  await f.save('natural', [{ id: 'rest', title: 'Sleep habits', text: 'Keep a regular bedtime.', keywords: [] }]);
  for (const [q, path] of [['elderly stability', '/senior-wellness?section=balance'], ['insomnia', '/natural-wellness?concern=rest'], ['cancel subscription', '/faq'], ['camera form coach', '/workout']]) {
    const hits = await f.retrieve(q, { limit: 1 });
    assert.equal(hits.length, 1, q);
    assert.equal(hits[0].path, path);
    assert.ok(hits[0].score >= 0.3 && hits[0].score <= 1);
  }
  for (const q of ['', 'the and how', 'Mars weather forecast', 'cancel a flight to Tokyo', 'zzqvv']) assert.deepEqual(await f.retrieve(q), [], q);
});

test('plural synonyms resolve to the same concepts as indexed words', () => {
  const doc = { id: 'habits', title: 'Everyday habits', text: 'Drink water through the day and ask about a remedy.', path: '/habits', role: 'guest' };
  const search = buildSearch([{ ...features({ title: doc.title, keywords: [], text: doc.text }), doc }]);
  assert.equal(search('fluids', 1)[0]?.path, '/habits');
  assert.equal(search('remedies', 1)[0]?.path, '/habits');
});

test('rejects untrusted sources, external paths and invalid access metadata; never stores queries', async t => {
  const f = await fixture(t, [{ ...route('x','Poison'), path: '//example.com' }, route('y','Poison','staff'), { ...route('z','Poison'), text: 'a@example.org' }]);
  await f.save('profiles', [route('u', 'Poison')]);
  assert.deepEqual(await f.retrieve('Poison canaryquery'), []);
  assert.doesNotMatch(await readFile(f.cache, 'utf8'), /Poison|canaryquery|example\.org/i);
});
test('keeps only the best paragraph per link and refreshes permissions without restart', async t => {
  const entry = { ...route('learn', 'Endurance'), text: 'Bike uphill.\n\n  Swim   laps.  ' };
  const f = await fixture(t, [entry]);
  const [hit] = await f.retrieve('swim laps');
  assert.equal(hit.text, 'Swim laps.');
  assert.equal((await f.retrieve('endurance')).length, 1);
  await f.save('routes', [{ ...entry, role: 'member' }]);
  assert.equal((await f.refreshIndex()).updated, 2);
  assert.deepEqual(await f.retrieve('swim laps'), []);
  assert.equal((await f.retrieve('swim laps', { role: 'member' }))[0].path, '/learn');
});

test('invalid source refresh must not serve a stale public snapshot', async t => {
  const f = await fixture(t, [route('guide', 'Endurance')]);
  assert.equal((await f.retrieve('endurance')).length, 1);
  await f.save('routes', {});
  await assert.rejects(f.refreshIndex());
  await assert.rejects(f.retrieve('endurance'));
  await f.save('routes', []);
  assert.deepEqual(await f.retrieve('endurance'), []);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import { createPostgresApp } from '../postgres/app.js';

const root = '/api/v1/workouts/form-coach/videos';
const context = { exercise: 'shoulder-press', equipment: 'dumbbells', cue: 'avoid back arch' };
const url = `${root}?${new URLSearchParams(context)}`;
const validId = 'Fixture_001';
const unlistedId = 'Fixture_002';
const unembeddableId = 'Fixture_003';
const unreturnedId = 'Fixture_004';
const video = (id, status = {}) => ({ kind: 'youtube#video', id,
  snippet: { title: 'Fixture shoulder press', channelTitle: 'Fixture channel' },
  status: { privacyStatus: 'public', uploadStatus: 'processed', embeddable: true, ...status } });

const fixtureApp = youtube => request(createPostgresApp({ youtube }));

test('no-key search uses only contextual fallback and rejects malformed query values', async () => {
  const api = fixtureApp({ key: '', fetch: () => assert.fail('no key must not contact the provider') });
  await api.get(url).expect(200).expect(({ body }) => {
    assert.equal(body.success, true);
    assert.deepEqual(body.data.videos, []);
    const target = new URL(body.data.searchUrl);
    assert.equal(target.origin + target.pathname, 'https://www.youtube.com/results');
    assert.equal(target.searchParams.get('search_query'), 'dumbbells shoulder press proper form avoid back arch');
  });
  await api.get(`${root}?exercise=plank&exercise=lunge`).expect(400);
  await api.get(`${root}?equipment=barbell`).expect(400);
  await api.get(`${root}?exercise=${'x'.repeat(81)}`).expect(400);
  await api.get(`${root}?exercise=Seated+Leg+Curl&cue=proper+form`).expect(200).expect(({ body }) => {
    assert.equal(new URL(body.data.searchUrl).searchParams.get('search_query'), 'seated leg curl proper form');
  });
  await api.get(`${root}?exercise=lunge&cue=${'x'.repeat(81)}`).expect(400);
  await api.get(`${root}?exercise=lunge&equipment=https%3A%2F%2Fexample.test`).expect(400);
  await api.get(`${root}?exercise=lunge&landmarks=xyz`).expect(400);
});

test('only exact, provider-confirmed public embeddable video IDs reach callers and concurrent cache misses coalesce', async () => {
  const calls = [];
  const api = fixtureApp({ key: 'fixture-key', fetch: async (target, options) => {
    assert.equal(target.origin, 'https://www.googleapis.com');
    assert.equal(options.headers['X-Goog-Api-Key'], 'fixture-key');
    assert.equal(options.redirect, 'error');
    assert.equal(target.searchParams.has('key'), false);
    calls.push(target.pathname);
    if (target.pathname.endsWith('/search')) {
      assert.equal(target.searchParams.get('q'), 'dumbbells shoulder press proper form avoid back arch');
      assert.equal(target.searchParams.get('type'), 'video');
      const items = [validId, validId, unlistedId, unembeddableId, 'bad/unsafe!'].map(videoId => ({ id: { kind: 'youtube#video', videoId } }));
      items.push({ id: { kind: 'youtube#playlist', videoId: unreturnedId } });
      return Response.json({ kind: 'youtube#searchListResponse', items });
    }
    assert.equal(target.searchParams.get('id'), [validId, unlistedId, unembeddableId].join(','));
    return Response.json({ kind: 'youtube#videoListResponse', items: [video(unreturnedId), video(unlistedId, { privacyStatus: 'unlisted' }), video(validId), video(unembeddableId, { embeddable: false })] });
  } });
  const responses = await Promise.all([api.get(url).expect(200), api.get(url).expect(200)]);
  responses.push(await api.get(url).expect(200));
  for (const { body } of responses) {
    assert.deepEqual(body.data.videos, [{ id: validId, title: 'Fixture shoulder press', channel: 'Fixture channel' }]);
    assert.equal(JSON.stringify(body).includes('fixture-key'), false);
  }
  assert.deepEqual(calls, ['/youtube/v3/search', '/youtube/v3/videos']);
});

test('provider error, malformed JSON and oversized response all fall back without leaking provider data', async () => {
  for (const body of [new Response('secret failure', { status: 403 }), new Response('not json'), new Response('x'.repeat(65537))]) {
    let calls = 0;
    const api = fixtureApp({ key: 'fixture-key', fetch: async () => { calls++; return body; } });
    for (let i = 0; i < 2; i++) await api.get(url).expect(200).expect(({ body: result }) => {
      assert.deepEqual(result.data.videos, []);
      assert.equal(JSON.stringify(result).includes('secret failure'), false);
    });
    assert.equal(calls, 1);
  }
});

test('distinct uncached requests cannot exhaust the daily provider budget', async () => {
  let calls = 0;
  const api = fixtureApp({ key: 'fixture-key', fetch: async () => {
    calls++;
    return Response.json({ kind: 'youtube#searchListResponse', items: [] });
  } });
  for (let i = 0; i < 82; i++) {
    await api.get(`${root}?exercise=plank&cue=context+${i}`).expect(200).expect(({ body }) => {
      assert.deepEqual(body.data.videos, []);
      assert.equal(new URL(body.data.searchUrl).searchParams.get('search_query'), `plank proper form context ${i}`);
    });
  }
  assert.equal(calls, 80);
});

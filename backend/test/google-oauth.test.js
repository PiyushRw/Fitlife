import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import express from 'express';
import request from 'supertest';

const config = {
  clientId: 'google-fixture-client',
  clientSecret: 'fixture-only-client-secret',
  redirectUri: 'http://localhost:5000/api/v1/auth/google/callback',
  frontendUrl: 'http://localhost:5173',
  jwtSecret: 'fixture-only-session-signing-key',
};

async function fixture({ verifiedEmail = true } = {}) {
  const { createGoogleHandlers } = await import('../controllers/googleOAuth.js');
  let credentials;
  let nonce;
  const app = express();
  const handlers = createGoogleHandlers({
    getConfig: () => config,
    exchange: async ({ code, verifier }) => {
      assert.equal(code, 'fixture-authorization-code');
      assert.equal(createHash('sha256').update(verifier).digest('base64url'), nonce.challenge);
      return { sub: 'provider-fixture-subject', email: 'fixture@example.test', email_verified: verifiedEmail, nonce: nonce.value };
    },
    issueSession: async identity => {
      credentials = identity;
      return 'fixture-app-session';
    },
  });
  app.get('/api/v1/auth/google/start', handlers.start);
  app.get('/api/v1/auth/google/callback', handlers.callback);
  return { api: request(app), setNonce: value => { nonce = value; }, identity: () => credentials };
}

test('loopback Google start uses the configured callback host before setting the state cookie', async () => {
  const { api } = await fixture();
  const flow = 'a'.repeat(43);
  const response = await api.get('/api/v1/auth/google/start').set('Host', '127.0.0.1:5000').query({ flow }).expect(302);
  assert.equal(response.headers.location, `http://localhost:5000/api/v1/auth/google/start?flow=${flow}`);
  assert.equal(response.headers['set-cookie'], undefined);
});

async function completeGoogleFixture({ api, setNonce }) {
  const flow = 'a'.repeat(43);
  const start = await api.get('/api/v1/auth/google/start').set('Host', 'localhost:5000').query({ flow }).expect(302);
  const url = new URL(start.headers.location);
  const state = url.searchParams.get('state');
  assert.equal(url.origin, 'https://accounts.google.com');
  assert.match(state, /^[\w-]{43}$/);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  setNonce({ value: url.searchParams.get('nonce'), challenge: url.searchParams.get('code_challenge') });
  const [stateCookie] = start.headers['set-cookie'];
  assert.match(stateCookie, /HttpOnly/);
  assert.match(stateCookie, /SameSite=Lax/);
  const result = await api.get('/api/v1/auth/google/callback')
    .query({ code: 'fixture-authorization-code', state }).set('Cookie', stateCookie.split(';')[0]).expect(302);
  const redirect = new URL(result.headers.location);
  assert.equal(redirect.origin, config.frontendUrl);
  assert.equal(redirect.pathname, '/login');
  assert.equal(redirect.search, '');
  const returnParams = new URLSearchParams(redirect.hash.slice(1));
  assert.equal(returnParams.get('flow'), flow);
  return returnParams;
}

test('Google authorization connects a verified provider subject to a FitLife session', async () => {
  const harness = await fixture();
  assert.equal((await completeGoogleFixture(harness)).get('google_token'), 'fixture-app-session');
  assert.equal(harness.identity().sub, 'provider-fixture-subject');
});

test('Google sign-in with an unverified email does not issue a FitLife session', async () => {
  const harness = await fixture({ verifiedEmail: false });
  const result = await completeGoogleFixture(harness);
  assert.equal(result.get('google_error'), 'sign-in-failed');
  assert.equal(result.has('google_token'), false);
  assert.equal(harness.identity(), undefined);
});

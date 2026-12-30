import { createHash, createHmac, randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';

const cookieName = 'fitlife_google_oauth';
const cookiePath = '/api/v1/auth/google/callback';
const startPath = '/api/v1/auth/google/start';
const loopbackHosts = ['localhost', '127.0.0.1'];
const lifetime = 10 * 60;
const random = () => randomBytes(32).toString('base64url');
const randomValue = /^[\w-]{43}$/;
const stateOptions = { issuer: 'fitlife', audience: 'fitlife-google-oauth' };
const stateKey = secret => createHmac('sha256', secret).update('FitLife Google state signing v1').digest();

export function googleConfig() {
  return {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI,
    frontendUrl: process.env.FRONTEND_URL,
    jwtSecret: process.env.JWT_SECRET,
  };
}

function validatedConfig(getConfig) {
  const config = getConfig();
  if (!['clientId', 'clientSecret', 'redirectUri', 'frontendUrl', 'jwtSecret'].every(name =>
    typeof config[name] === 'string' && config[name].trim())) throw new Error('OAuth configuration missing');
  const callback = new URL(config.redirectUri);
  const frontend = new URL(config.frontendUrl);
  const allowed = url => !url.username && !url.password && !url.search && !url.hash &&
    (url.protocol === 'https:' || (url.protocol === 'http:' && loopbackHosts.includes(url.hostname)));
  if (!allowed(callback) || !allowed(frontend) || callback.pathname !== cookiePath || frontend.pathname !== '/') {
    throw new Error('Invalid OAuth URLs');
  }
  return { ...config, frontend, secure: callback.protocol === 'https:' };
}

async function exchangeGoogleCode({ code, verifier, config }) {
  const client = new OAuth2Client(config.clientId, config.clientSecret, config.redirectUri);
  const { tokens } = await client.getToken({ code, codeVerifier: verifier });
  if (!tokens.id_token) throw new Error('Google returned no ID token');
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: config.clientId });
  return ticket.getPayload();
}

function cookieOptions(config) {
  return { httpOnly: true, secure: config.secure, sameSite: 'lax', path: cookiePath };
}

export function createGoogleHandlers({ getConfig = googleConfig, exchange = exchangeGoogleCode, issueSession }) {
  return {
    start(req, res) {
      res.set('Cache-Control', 'no-store');
      if (typeof req.query.flow !== 'string' || !randomValue.test(req.query.flow)) {
        return res.status(400).json({ success: false, error: 'Start Google sign-in from the FitLife login page.' });
      }
      let config;
      try {
        config = validatedConfig(getConfig);
      } catch {
        return res.status(503).json({ success: false, error: 'Google sign-in is unavailable.' });
      }
      const callbackUrl = new URL(config.redirectUri);
      const requestHost = req.hostname?.toLowerCase();
      // Set the state cookie on the exact loopback host Google will return to.
      if (loopbackHosts.includes(requestHost) && loopbackHosts.includes(callbackUrl.hostname) &&
          requestHost !== callbackUrl.hostname) {
        const startUrl = new URL(startPath, callbackUrl);
        startUrl.searchParams.set('flow', req.query.flow);
        return res.redirect(startUrl.href);
      }
      const verifier = random();
      const nonce = random();
      const state = random();
      const cookie = jwt.sign({ verifier, nonce, state, flow: req.query.flow }, stateKey(config.jwtSecret),
        { ...stateOptions, algorithm: 'HS256', expiresIn: lifetime });
      res.cookie(cookieName, cookie, { ...cookieOptions(config), maxAge: lifetime * 1000 });
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: config.clientId, redirect_uri: config.redirectUri, response_type: 'code', scope: 'openid email profile',
        state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
      });
      return res.redirect(url.href);
    },

    async callback(req, res) {
      res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
      let config;
      try {
        config = validatedConfig(getConfig);
      } catch {
        return res.status(503).json({ success: false, error: 'Google sign-in is unavailable.' });
      }
      res.clearCookie(cookieName, cookieOptions(config));
      const redirect = new URL('/login', config.frontend);
      let sessionState;
      try {
        const cookie = req.headers.cookie?.split(';').map(value => value.trim()).find(value => value.startsWith(`${cookieName}=`));
        const { code, state } = req.query;
        const verified = jwt.verify(cookie?.slice(cookieName.length + 1), stateKey(config.jwtSecret),
          { ...stateOptions, algorithms: ['HS256'] });
        if (typeof state !== 'string' || verified.state !== state) throw new Error('Invalid OAuth state');
        sessionState = verified;
        if (typeof code !== 'string' || !code || req.query.error) throw new Error('No authorization code');
        const payload = await exchange({ code, verifier: sessionState.verifier, config });
        if (payload?.nonce !== sessionState.nonce || payload.email_verified !== true ||
          typeof payload.sub !== 'string' || !payload.sub || typeof payload.email !== 'string' || !payload.email) {
          throw new Error('Google identity could not be verified');
        }
        const token = await issueSession(payload);
        redirect.hash = new URLSearchParams({ google_token: token, flow: sessionState.flow });
      } catch {
        redirect.hash = new URLSearchParams({ google_error: 'sign-in-failed', ...(sessionState ? { flow: sessionState.flow } : {}) });
      }
      return res.redirect(redirect.href);
    },
  };
}

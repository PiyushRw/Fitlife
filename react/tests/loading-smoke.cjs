const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { chromium } = require('playwright');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const profileChunk = /\/assets\/Profile[.-].+\.js$/i;

function gate() {
  let release;
  const pending = new Promise(done => { release = done; });
  return { pending, release };
}

// Serve a production build on an OS-assigned loopback port, with no upstream proxy.
async function serveBuild() {
  const root = resolve(process.env.FITLIFE_TEST_BUILD || resolve(__dirname, '../dist'));
  await readFile(resolve(root, 'index.html'));
  const server = createServer(async (request, response) => {
    const { pathname } = new URL(request.url, 'http://127.0.0.1');
    const file = resolve(root, `.${request.headers.accept?.includes('text/html') || !extname(pathname) ? '/index.html' : pathname}`);
    try {
      if (pathname.startsWith('/api/') || !file.startsWith(root + sep)) throw new Error('Not a static asset');
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  return server;
}

async function checkLayout(page, width) {
  const heading = page.getByRole('heading', { name: 'Profile', exact: true });
  await heading.waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  assert.ok(await heading.evaluate(el => el.scrollWidth <= el.clientWidth));
  return heading.boundingBox();
}

(async () => {
  const server = await serveBuild();
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const browser = await chromium.launch();
    try {
      for (const width of [320, 1440]) {
        const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        const user = { id: 'loading-fixture', firstName: 'Loading', fullName: 'Loading Fixture', isAdmin: false };
        const routeGate = gate();
        const dataGate = gate();
        let holdProfileData = false;

        await page.addInitScript(() => localStorage.setItem('fitlife_token', 'browser-fixture-only'));
        await page.route('**/*', async route => {
          const target = new URL(route.request().url());
          if (target.pathname === '/api/v1/auth/me') {
            const headers = {
              'access-control-allow-origin': origin,
              'access-control-allow-credentials': 'true',
              'access-control-allow-headers': 'authorization, content-type',
              'access-control-allow-methods': 'GET, OPTIONS',
            };
            if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
            if (holdProfileData) await dataGate.pending;
            return route.fulfill({ headers, json: { success: true, data: { user } } });
          }
          if (target.origin !== origin || route.request().resourceType() === 'font') return route.abort();
          if (profileChunk.test(target.pathname)) await routeGate.pending;
          if (target.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { success: false } });
          return route.continue();
        });

        try {
          await Promise.all([
            page.waitForRequest(request => profileChunk.test(new URL(request.url()).pathname)),
            page.goto(`${origin}/profile`, { waitUntil: 'commit' }),
          ]);
          await page.getByRole('link', { name: 'FitLife home' }).waitFor();
          await page.getByRole('status').filter({ hasText: 'Loading profile…' }).waitFor();
          await page.getByRole('button', { name: 'Loading', exact: true }).waitFor();
          const routePosition = await checkLayout(page, width);

          holdProfileData = true;
          const pending = page.getByRole('status').filter({ hasText: 'Loading your profile…' });
          const profileRequest = page.waitForRequest(request => request.method() === 'GET' && new URL(request.url()).pathname === '/api/v1/auth/me');
          routeGate.release();
          await Promise.all([pending.waitFor(), profileRequest]);
          const pendingPosition = await checkLayout(page, width);
          assert.equal(pendingPosition.x, routePosition.x);
          assert.equal(pendingPosition.y, routePosition.y);
          const workouts = page.getByRole('navigation', { name: 'Training journal' }).getByRole('link', { name: 'Training', exact: true });
          await workouts.focus();
          assert.equal(await page.getByRole('button', { name: 'Edit Profile' }).count(), 0);
          const skeleton = page.locator('.fitlife-skeleton-piece').first();
          assert.equal(await skeleton.evaluate(el => getComputedStyle(el).animationName), 'none');

          dataGate.release();
          await page.getByText('Loading Fixture', { exact: true }).waitFor();
          await pending.waitFor({ state: 'detached' });
          const loadedPosition = await checkLayout(page, width);
          assert.equal(loadedPosition.x, pendingPosition.x);
          assert.equal(loadedPosition.y, pendingPosition.y);
          assert.ok(await workouts.evaluate(el => el === document.activeElement), 'Profile navigation keeps focus when data arrives');
          assert.deepEqual(errors, []);
          console.log(`Loading smoke passed at ${width}px`);
        } finally {
          routeGate.release();
          dataGate.release();
          await page.close();
        }
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
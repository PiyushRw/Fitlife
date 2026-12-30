const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { extname, resolve } = require('node:path');
const { chromium } = require('playwright');

const path = '/api/v1/workouts/form-coach/sessions';
const fixture = '/tests/form-coach-fixture.html';

async function startServer() {
  const [{ build }, { default: react }] = await Promise.all([import('vite'), import('@vitejs/plugin-react')]);
  const root = resolve(__dirname, '..');
  const output = await build({
    root, configFile: false, envDir: false, plugins: [react()], logLevel: 'error',
    define: { 'import.meta.env.VITE_API_URL': 'window.location.origin' },
    build: { write: false, rollupOptions: { input: resolve(__dirname, 'form-coach-fixture.html') } },
  });
  const files = new Map(output.output.map(item => [`/${item.fileName}`, item.type === 'asset' ? item.source : item.code]));
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
  const server = createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    if (!files.has(pathname)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': types[extname(pathname)] || 'application/octet-stream' }).end(files.get(pathname));
  });
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  return server;
}

const installFixtures = require('./camera-fixture.cjs');

async function open(browser, origin, mode) {
  const width = mode === 'real' ? 1440 : 320;
  const page = await browser.newPage({ viewport: { width, height: 800 }, serviceWorkers: 'block' });
  const requests = [];
  const posts = [];
  page.on('request', req => requests.push(req.url()));
  await page.addInitScript(installFixtures, mode);
  if (mode !== 'real') await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().resourceType() === 'font') return route.abort();
    if (url.pathname !== path) return route.continue();
    posts.push({ method: route.request().method(), payload: route.request().postDataJSON(), auth: route.request().headers().authorization });
    return route.fulfill(posts.length === 1 ? { status: 503, json: {} } : { json: { success: true, data: { id: 'test-session' } } });
  });
  await page.goto(`${origin}${fixture}`);
  const opener = page.getByRole('button', { name: 'Open coach' });
  await opener.click();
  await page.getByRole('dialog', { name: 'Form Coach' }).waitFor();
  assert.deepEqual(await page.evaluate(() => [coachFixture.calls, coachFixture.workers]), [0, 0]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  const dialog = page.getByRole('dialog', { name: 'Form Coach' });
  assert.deepEqual(await dialog.evaluate(el => [el.offsetWidth, el.offsetHeight]), [width, 800]);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(requests.some(url => /pose\.worker|wasm|pose_landmarker/.test(url)), false);
  await page.getByRole('button', { name: 'Start camera' }).click();
  return { page, opener, posts, requests };
}

(async () => {
  const server = await startServer();
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    try {
      if (process.argv.includes('--real-model')) {
        const { page, requests } = await open(browser, origin, 'real');
        page.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
        page.on('requestfailed', request => console.error(request.url(), request.failure()?.errorText));
        const noPose = page.getByText('No pose detected.', { exact: true });
        const alert = page.getByRole('alert');
        await noPose.or(alert).waitFor({ timeout: 50000 });
        assert.equal(await alert.count(), 0, `Model did not initialize; requests: ${requests.join(' ')}`);
        assert.ok(requests.some(url => /pose_landmarker_lite\.task/.test(url)));
        assert.ok(requests.some(url => /vision_wasm.*\.wasm/.test(url)));
        await page.getByRole('button', { name: 'End session' }).click();
        assert.deepEqual(await page.evaluate(() => [coachFixture.stopped, coachFixture.terminations]), [1, 1]);
        console.log('Real Pose Landmarker initialized and processed synthetic video; no human pose was tested.');
        return;
      }
      for (const mode of ['denied', 'late', 'worker-fail', 'close-live', 'live']) {
        const { page, opener, posts } = await open(browser, origin, mode);
        if (mode === 'denied') {
          await page.getByRole('alert').filter({ hasText: 'Camera permission was denied' }).waitFor();
          assert.equal(await page.evaluate(() => coachFixture.workers), 0);
        } else if (mode === 'late') {
          await page.waitForFunction(() => Boolean(coachFixture.release));
          await page.keyboard.press('Escape');
          await opener.waitFor();
          assert.equal(await opener.evaluate(el => document.activeElement === el), true);
          await page.evaluate(() => coachFixture.release());
          await page.waitForFunction(() => coachFixture.stopped === 1);
          assert.equal(await page.evaluate(() => coachFixture.workers), 0);
        } else if (mode === 'worker-fail') {
          await page.getByRole('alert').filter({ hasText: 'Pose tracking could not load' }).waitFor();
          assert.deepEqual(await page.evaluate(() => [coachFixture.stopped, coachFixture.terminations]), [1, 1]);
          await page.getByRole('button', { name: 'Try again' }).waitFor();
        } else if (mode === 'close-live') {
          await page.getByText('No pose detected.', { exact: true }).waitFor();
          await page.keyboard.press('Escape');
          assert.equal(await opener.evaluate(el => document.activeElement === el), true);
          assert.deepEqual(await page.evaluate(() => [coachFixture.stopped, coachFixture.terminations]), [1, 1]);
          assert.deepEqual(posts, []);
        } else {
          await page.getByText('No pose detected.', { exact: true }).waitFor();
          await page.waitForFunction(() => coachFixture.frames >= 3);
          assert.equal(await page.evaluate(() => coachFixture.constraints.audio), false);
          assert.equal(await page.evaluate(() => coachFixture.peak), 1);
          const mirror = page.getByRole('button', { name: 'Mirror', pressed: true });
          const overlay = page.getByRole('button', { name: 'Overlay', pressed: true });
          const transforms = () => page.locator('.coach-preview :is(video, canvas)').evaluateAll(nodes =>
            nodes.map(node => getComputedStyle(node).transform));
          assert.deepEqual(await transforms(), Array(2).fill('matrix(-1, 0, 0, 1, 0, 0)'));
          await mirror.click();
          assert.deepEqual(await transforms(), ['none', 'none']);
          await overlay.click();
          assert.equal(await page.locator('.coach-preview canvas').isVisible(), false);
          assert.equal(await page.locator('.coach-preview video').isVisible(), true);
          await page.getByLabel('Exercise').selectOption('squat');
          await page.getByRole('button', { name: 'Pause' }).click();
          assert.deepEqual(await page.evaluate(() => [coachFixture.stopped, coachFixture.terminations]), [1, 1]);
          await page.getByRole('button', { name: 'Resume' }).click();
          await page.getByText('No pose detected.', { exact: true }).waitFor();
          assert.equal(await page.getByLabel('Exercise').inputValue(), 'squat');
          await page.evaluate(() => { coachFixture.squatFrame = 0; });
          await page.getByText('Tracking movement', { exact: true }).waitFor();
          await page.getByRole('listitem').filter({ hasText: /^1 rep$/ }).waitFor();
          await page.getByRole('button', { name: 'Overlay', pressed: false }).click();
          assert.equal(await page.locator('.coach-preview canvas').isVisible(), true);
          assert.deepEqual(await transforms(), ['none', 'none']);
          await page.getByRole('button', { name: 'Mark set' }).click();
          for (const [width, height] of [[320, 640], [844, 390], [1280, 720]]) {
            await page.setViewportSize({ width, height });
            const surfaces = page.locator('.form-coach, .coach-panel');
            assert.ok(await surfaces.evaluateAll(nodes => nodes.length === 2 && nodes.every(el =>
              el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)),
              `Live controls overflow at ${width}x${height}`);
          }
          await page.getByRole('button', { name: 'End session' }).click();
          assert.deepEqual(await page.evaluate(() => [coachFixture.stopped, coachFixture.terminations]), [2, 2]);
          assert.deepEqual(posts, []);
          await page.getByRole('button', { name: 'Save session' }).click();
          await page.getByRole('alert').filter({ hasText: 'Service unavailable' }).waitFor();
          await page.getByRole('button', { name: 'Save session' }).click();
          await page.getByText('Session saved.', { exact: true }).waitFor();
          assert.equal(await page.locator('[data-saved]').getAttribute('data-saved'), 'test-session');
          assert.equal(posts.length, 2);
          assert.deepEqual(posts[0], posts[1]);
          assert.equal(posts[0].method, 'POST');
          assert.equal(posts[0].auth, 'Bearer fake-form-coach-token');
          assert.deepEqual(Object.keys(posts[0].payload).sort(), ['durationSeconds', 'exercises']);
          assert.ok(Number.isInteger(posts[0].payload.durationSeconds));
          assert.equal(posts[0].payload.exercises.squat.reps, 1);
          assert.equal(posts[0].payload.exercises.squat.sets, 1);
          assert.doesNotMatch(JSON.stringify(posts[0].payload), /landmark|frame|video/i);
        }
        await page.close();
        console.log(`Form Coach ${mode} scenario passed (Chromium fake camera / scripted worker).`);
      }
    } finally { await browser.close(); }
  } finally { await server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
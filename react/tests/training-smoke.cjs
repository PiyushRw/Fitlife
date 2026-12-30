const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
const token = 'journal-local-fixture';

async function fits(page, locator) {
  const box = await locator.boundingBox();
  const { width } = page.viewportSize();
  assert.ok(box && box.x >= 0 && box.x + box.width <= width + 0.5, JSON.stringify(box));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 768, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(value => localStorage.setItem('fitlife_token', value), token);
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
        const options = { headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' } };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...options.headers, 'access-control-allow-methods': 'GET, PUT, POST', 'access-control-allow-headers': 'content-type, authorization' } });
        const reply = data => route.fulfill({ ...options, json: { success: true, data } });
        if (url.pathname === '/api/v1/auth/me') return reply({ user: { _id: 'training-smoke', firstName: 'Tester' } });
        if (url.pathname.endsWith('/videos')) return reply({ videos: [] });
        return reply({ id: 'exercise' });
      });
      const button = name => page.getByRole('button', { name, exact: true });
      const capture = async stage => {
        if (process.env.FITLIFE_CAPTURE_DIR) await page.screenshot({ path: `${process.env.FITLIFE_CAPTURE_DIR}/training-${stage}-${width}.png` });
      };
      await page.goto(`${origin}/workout`);
      await fits(page, button('Add exercise'));
      assert.equal(await page.getByRole('progressbar').count(), 0);
      await capture('empty');
      await button('Add exercise').click();
      await page.getByLabel('Exercise name').fill('bench');
      await button('Bench Press').click();
      await page.getByLabel('Sets', { exact: true }).fill('2');
      await button('Add to workout').click();
      await fits(page, button('Log set'));
      await page.getByLabel('Weight (kg)').fill('22.5');
      await page.getByLabel('Auto rest').selectOption('90');
      await button('Log set').click();
      await button('+15s').click();
      assert.match(await page.getByRole('timer').innerText(), /1:4/);
      await fits(page, button('Skip rest'));
      await capture('rest');
      await page.reload();
      await button('Resume workout').click();
      await button('Skip rest').click();
      await button('Undo last set').click();
      assert.equal(await page.getByRole('progressbar').getAttribute('value'), '0');
      await page.getByLabel('Auto rest').selectOption('0');
      await page.getByLabel('Weight (kg)').fill('25');
      await button('Log set').click();
      assert.equal(await page.getByRole('timer').count(), 0);
      await button('Log set').click();
      await button('Finish workout').click();
      await page.reload();
      await page.getByText('Workout history', { exact: true }).click();
      await page.locator('summary').filter({ hasText: 'Bench Press' }).click();
      await page.getByText('Set 2 · 10 reps · 25 kg').waitFor();
      await page.getByText('Exercise library', { exact: true }).click();
      await page.getByLabel('Search exercises').fill('deadlift');
      await button('Romanian Deadlift').click();
      await page.getByRole('link', { name: 'Search on YouTube' }).waitFor();
      await button('Open Form Coach').click();
      await page.getByRole('button', { name: /Start camera/i }).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForURL(`${origin}/workout`);
      await page.getByRole('link', { name: 'Form Coach', exact: true }).click();
      await page.getByRole('button', { name: /Start camera/i }).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForURL(`${origin}/workout`);
      await page.goto(`${origin}/workout?coach=1`);
      await page.getByRole('button', { name: /Start camera/i }).waitFor();
      await page.keyboard.press('Escape');
      await page.waitForURL(`${origin}/workout`);
      assert.deepEqual(errors, []);
      console.log(`Training passed at ${width}px`);
      await page.close();
    }
  } finally { await browser.close(); }
})();

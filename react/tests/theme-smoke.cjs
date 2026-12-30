const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';

// Sample actual computed colors on solid surfaces (not text over photos).
async function check(page, selector) {
  await page.evaluate(() => document.fonts.ready);
  const failures = await page.locator(selector).evaluateAll(nodes => {
    const failures = [];
    const luminance = rgb => rgb.match(/[\d.]+/g).slice(0, 3).reduce((sum, channel, i) => {
      const v = channel / 255;
      return sum + [0.2126, 0.7152, 0.0722][i] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
    }, 0);
    if (document.documentElement.dataset.theme === 'light') {
      const canvas = luminance(getComputedStyle(document.body).backgroundColor);
      if (canvas > .80) failures.push('light canvas too close to white');
      const menu = document.getElementById('wellness-links');
      if (menu && luminance(getComputedStyle(menu).backgroundColor) > .88) failures.push('bright white panel');
    }
    if (document.documentElement.scrollWidth > innerWidth) failures.push('page overflow');
    let samples = 0;
    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (rect.left < -1 || rect.right > innerWidth + 1 || (el.matches('h1') && el.scrollWidth > el.clientWidth)) failures.push(`overflow ${el.className}`);
      let surface = el;
      while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') surface = surface.parentElement;
      if (!surface) continue;
      const bg = getComputedStyle(surface).backgroundColor;
      if (!bg.startsWith('rgb(')) continue;
      const a = luminance(getComputedStyle(el).color), b = luminance(bg);
      const ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
      if (ratio < 4.5) failures.push(`${el.className} ${ratio.toFixed(2)}:1`);
      samples++;
    }
    if (!samples) failures.push('no contrast samples');
    return failures;
  });
  assert.deepEqual(failures, [], `${page.url()} ${page.viewportSize().width}: ${failures.join(', ')}`);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 768, 951, 1280, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { success: true, data: url.pathname.endsWith('/me') ? { user: { id: 'theme', firstName: 'AlexandriaLongSurname' } } : [] } });
        return url.origin === origin ? route.continue() : route.abort();
      });
      await page.goto(origin);
      await page.locator('h1').waitFor();
      const toggle = page.getByRole('switch', { name: 'Light theme' });
      const wellness = page.getByRole('button', { name: 'Wellness', exact: true });
      assert.equal(await toggle.count(), 1, 'Theme control missing');
      for (const light of [false, true]) {
        if (light) {
          await toggle.press('Space');
          await page.reload();
          await page.locator('h1').waitFor();
        }
        assert.equal(await toggle.isChecked(), light);
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).colorScheme), light ? 'light' : 'dark');
        await wellness.press('Enter');
        await page.keyboard.press('Tab');
        const menu = page.locator('#wellness-links');
        assert.equal(await menu.getByRole('link', { name: 'Senior Wellbeing' }).getAttribute('href'), '/senior-wellness');
        assert.equal(await menu.getByRole('link', { name: 'Natural Wellness' }).getAttribute('href'), '/natural-wellness');
        assert.ok(await menu.evaluate(el => el.contains(document.activeElement)));
        await check(page, '.journal-header a, .journal-header button, h1, .cover-copy p, .cover-copy .journal-action');
        await page.keyboard.press('Escape');
        assert.ok(await wellness.evaluate(el => el === document.activeElement && el.matches(':focus-visible')));
        assert.ok(await menu.isHidden());
      }
      for (const path of ['/senior-wellness', '/natural-wellness']) {
        await wellness.click();
        await page.locator(`#wellness-links a[href="${path}"]`).click();
        await page.waitForURL(origin + path);
        await page.locator('main h1').waitFor();
        assert.ok(await page.locator('#wellness-links').isHidden());
        await check(page, 'main h1, .journal-header button');
      }
      await page.goto(origin + '/login');
      await page.locator('input[type=email]').waitFor();
      await check(page, '.auth-form input, .auth-form button');
      await page.evaluate(() => localStorage.setItem('fitlife_token', 'local-demo'));
      await page.goto(origin + '/workout');
      await page.locator('h1').waitFor();
      const nav = page.getByRole('navigation', { name: 'Training journal' });
      assert.equal(await nav.getByRole('link').count(), 5);
      await check(page, '.journal-header a, .journal-header button, h1');
      await nav.getByRole('link', { name: 'Form Coach' }).click();
      await page.locator('.form-coach[open]').waitFor();
      assert.equal(await page.locator('.form-coach').evaluate(el => getComputedStyle(el).colorScheme), 'dark');
      await check(page, '.form-coach h2, .coach-intro, .coach-cue strong, .coach-actions button');
      await page.keyboard.press('Escape');
      await toggle.click();
      assert.equal(await toggle.isChecked(), false);
      assert.deepEqual(errors, []);
      await page.close();
      console.log('PASS theme, wellness keyboard navigation, contrast and layout', width);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [width, fallback] of [[390, false], [320, false], [320, true], [768, false], [1440, false]]) {
      const height = width < 768 ? 640 : 900;
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(10000);
      await page.route('**/*', route => {
        const target = new URL(route.request().url());
        const blockedFont = fallback && route.request().resourceType() === 'font';
        return target.origin === origin && !target.pathname.startsWith('/api/') && !blockedFont ? route.continue() : route.abort();
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const route = width === 768 ? '/home' : width === 320 ? '/HomePage.html' : '/';
      const response = await page.goto(`${origin}${route}`);
      assert.equal(response.status(), 200);
      const heading = page.getByRole('heading', { level: 1 });
      await heading.waitFor();
      assert.equal(new URL(page.url()).pathname, width === 768 ? '/home' : '/');
      const [scrollWidth, titleFits] = await heading.evaluate(el => [
        document.documentElement.scrollWidth, el.scrollWidth <= el.clientWidth,
      ]);
      const scenario = `${width}px${fallback ? ' with fallback font' : ''}`;
      assert.equal(scrollWidth, width, `Landing overflows at ${scenario}`);
      assert.ok(titleFits, `Heading overflows its content column at ${scenario}`);
      const action = page.getByRole('link', { name: 'Sign in to build a plan' });
      for (const element of [heading, action, page.getByRole('link', { name: 'AI Companion', exact: true })]) {
        const box = await element.boundingBox();
        assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height,
          `First-screen content not in view at ${width}px: ${await element.textContent()}`);
      }
      const photo = page.locator('main img').first();
      await photo.waitFor();
      assert.ok(await photo.evaluate(async img => {
        await img.decode();
        return img.naturalWidth > 0;
      }), 'Hero photo did not load');
      assert.equal(await action.evaluate(link => {
        const { x, y, width, height } = link.getBoundingClientRect();
        return link.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      }), true, 'Primary action is covered');
      for (let i = 0; i < 8 && !await action.evaluate(link => link === document.activeElement); i++) {
        await page.keyboard.press('Tab');
      }
      assert.ok(await action.evaluate(link => link === document.activeElement));
      assert.ok(await action.evaluate(link => link.matches(':focus-visible')));
      await action.press('Enter');
      await page.waitForURL(`${origin}/login`);
      await page.getByRole('heading', { name: /sign in|welcome back/i }).waitFor();
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`PASS ${width}px: no overflow, first-screen navigation and CTA, loaded photo, keyboard sign-in`);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

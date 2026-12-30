const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
const path = '/natural-wellness';
assert.ok(existsSync(`${__dirname}/../src/wellness/natural.json`), 'Missing wellness library');
const guides = require('../src/wellness/natural.json');
assert.equal(new Set(guides.map(g => g.id)).size, guides.length);
for (const g of guides) {
  for (const field of ['id', 'title', 'text', 'grade', 'limits', 'use', 'allergies', 'avoid', 'interactions', 'clinician', 'emergency']) assert.ok(g[field]?.trim(), `${g.id}: ${field}`);
  assert.ok(g.keywords.length && g.sources.length && g.categories.length);
  for (const source of g.sources) assert.ok(source.title && new URL(source.url).protocol === 'https:');
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      page.setDefaultTimeout(7000);
      const errors = [];
      const secret = 'privatexyz';
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*', route => {
        const req = route.request();
        if ((req.url() + req.postData()).includes(secret)) errors.push('Search leaked');
        return new URL(req.url()).origin === origin ? route.continue() : route.abort();
      });
      await page.goto(`${origin}${path}?concern=hypertension`);
      const search = page.locator('#natural-search');
      const results = page.locator('#natural-results');
      await results.locator('summary:focus').waitFor();
      assert.match(await results.locator('details[open]').innerText(), /banana/i);
      for (const g of guides) {
        await page.evaluate(id => {
          history.pushState({}, '', `?concern=${id}`);
          dispatchEvent(new PopStateEvent('popstate'));
        }, g.id);
        const active = results.locator('details[open]').filter({ hasText: g.title });
        await active.locator('summary:focus').waitFor();
        assert.equal(await active.locator('a[rel~=noreferrer]').count(), g.sources.length);
        assert.ok((await active.innerText()).includes(g.emergency));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      }
      await page.goto(`${origin}${path}?q=hard+stools`);
      await results.getByText('Constipation', { exact: true }).waitFor();
      await page.waitForURL(`${origin}${path}`);
      assert.equal(await search.inputValue(), 'hard stools');
      await search.fill(secret);
      await results.getByText(/no guides/i).waitFor();
      assert.equal(page.url(), origin + path);
      assert.ok(await page.evaluate(s => !JSON.stringify([localStorage, sessionStorage]).includes(s), secret));
      await search.fill('');
      const teas = page.getByRole('button', { name: 'Teas', exact: true });
      await teas.click();
      assert.equal(await results.locator('details').count(), guides.filter(g => g.categories.includes('Teas')).length);
      await results.locator('summary').first().press('Enter');
      await results.locator('details[open]').waitFor();
      assert.deepEqual(errors, []);
      console.log(`${width}px: ${guides.length} guides, navigation, safety, sources, search, privacy, filters and keyboard passed`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

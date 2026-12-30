import process from 'node:process';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(`dist/${file}`, 'utf8');
test('public pages expose distinct HTML without JS; private routes stay out', () => {
  const titles = new Set();
  for (const slug of ['index','nutrition','workout','senior-wellness','natural-wellness','faq']) {
    const html = read(`${slug}.html`);
    assert.match(html, /<main[ >]/);
    assert.match(html, /<h1>/);
    assert.match(html, /name="description"/);
    assert.match(html, /property="og:title"/);
    const title = html.match(/<title>(.*?)<\/title>/)[1];
    assert.ok(!titles.has(title)); titles.add(title);
    JSON.parse(html.match(/type="application\/ld\+json"[^>]*>(.*?)<\/script>/)[1]);
  }
  for (const slug of ['profile','progress','admin','login','today']) assert.match(read(`${slug}.html`), /content="noindex,follow"/);
  if (process.env.VITE_SITE_URL) {
    const origin = new URL(process.env.VITE_SITE_URL).origin;
    assert.ok(read('robots.txt').includes(`Sitemap: ${origin}/sitemap.xml`));
    const map = read('sitemap.xml');
    const privatePaths = ['login','profile','admin','progress','today'];
    for (const match of map.matchAll(/<loc>(.*?)<\/loc>/g)) {
      const url = new URL(match[1]); assert.equal(url.origin,origin);
      assert.notEqual(url.hostname,'localhost');
      assert.ok(!privatePaths.includes(url.pathname.split('/')[1]), url.href);
      assert.ok(read(`${url.pathname.slice(1)||'index'}.html`).includes(`rel="canonical" href="${url.href}"`));
    }
  }
});
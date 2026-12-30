const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch();
  const origin=process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
  try {
    const page=await browser.newPage();
    await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await page.goto(origin);
    const site=await page.locator('meta[name="fitlife-origin"]').getAttribute('content');
    await page.locator('footer a[href="/natural-wellness"]').first().click({timeout:5000});
    await page.waitForSelector('#natural-results');
    assert.match(await page.title(),/Natural Wellness/);
    assert.equal(await page.locator('meta[name="description"]').count(),1);
    assert.equal(await page.locator('link[rel="canonical"]').count(),site?1:0);
    if(site) assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'),site+'/natural-wellness');
    await page.goto(origin+'/login');
    await page.locator('input[type=email]').waitFor();
    assert.equal(await page.locator('meta[name="robots"]').getAttribute('content'),'noindex,follow');
    assert.equal(await page.locator('link[rel="canonical"]').count(),0);
    console.log('PASS public SPA navigation and private noindex');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

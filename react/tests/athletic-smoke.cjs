const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 768, 1024, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 860 } });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.setDefaultTimeout(4000);
      await page.addInitScript(() => localStorage.setItem('fitlife_token', 'local-demo'));
      let owner = 'fixture';
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
        const data = url.pathname.endsWith('/me') ? { user: { id:owner, firstName:'Sam' } }
          : url.pathname.endsWith('/today') ? {totalNutrients:{ calories:740, protein:46, carbohydrates:81, fats:21 },targetNutrients:{ calories:2100, protein:130, carbohydrates:250, fats:70 }}
          : [{id:'only', createdAt:new Date().toISOString(), durationSeconds:90, exercises:{squat:{reps:12,sets:1,incompleteReps:0,issueReps:0,issues:{}}}}];
        return route.fulfill({ json:{success:true,data} });
      });
      async function check(name) {
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        assert.equal(await page.locator('h1').evaluate(el => el.scrollWidth <= el.clientWidth),true);
        if (process.env.FITLIFE_CAPTURE_DIR) await page.screenshot({path:`${process.env.FITLIFE_CAPTURE_DIR}/${name}-${width}.png`});
      }
      await page.goto(origin+'/today');
      await page.getByRole('heading',{name:'Today',exact:true}).waitFor();
      await page.getByText('740',{exact:true}).waitFor();
      const nav = page.getByRole('navigation',{name:'Training journal'});
      assert.equal(await nav.getByRole('link').count(),5);
      await page.getByRole('button',{name:'Plan week'}).click();
      await page.getByRole('dialog').getByRole('combobox').first().selectOption({label:'Strength'});
      await page.getByRole('button',{name:'Save week'}).click();
      await page.reload();
      await page.getByText('Strength',{exact:true}).first().waitFor();
      await page.getByText('740',{exact:true}).waitFor();
      await check('today');
      await nav.getByRole('link',{name:'Progress'}).click();
      await page.getByText('12',{exact:true}).waitFor();
      await check('progress');
      await page.getByRole('button',{name:'Sam'}).click();
      await page.getByRole('link',{name:'Profile',exact:true}).click();
      await page.getByRole('button',{name:'Edit profile'}).waitFor();
      await check('account');
      owner = 'different';
      await page.goto(origin+'/today');
      await page.getByText('740',{exact:true}).waitFor();
      assert.equal(await page.getByText('Strength',{exact:true}).count(),0);
      assert.equal(await page.locator('.ath-nav [aria-current=page]').count(),1);
      assert.deepEqual(errors, []);
      await page.close();
      console.log('PASS athletic navigation, weekly plan, intake, progress and profile',width);
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});
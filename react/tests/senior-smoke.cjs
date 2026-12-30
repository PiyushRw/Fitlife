const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
const path = '/api/v1/wellbeing';
(async () => {
  const browser = await chromium.launch();
  try {
    for (const signedIn of [false, true]) {
      const page = await browser.newPage({viewport:{width: 320, height: 820}});
      page.setDefaultTimeout(6500);
      await page.clock.setFixedTime(new Date('2026-12-11T12:30:00Z'));
      const errors = [], writes = [];
      page.on('pageerror', e => errors.push(e.message));
      if (signedIn) await page.addInitScript(() => localStorage.setItem('fitlife_token', 'fixture'));
      let reads = 0, fail = false;
      const state = {profile:{}, entry:{sleepHours:7, waterMl:100, completed:['stretch']}, history:[]};
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
        let data = url.pathname.endsWith('/me') ? {user:{id:'test',firstName:'Sam'}} : {};
        if (url.pathname === path) {
          if (req.method() === 'PUT') {
            writes.push(req.postDataJSON());
            if (fail) return route.fulfill({status:503,json:{success:false}});
            Object.assign(state, writes.at(-1));
          } else {
            reads++;
            state.day = url.searchParams.get('day');
          }
          data = {...state,history:[{day:state.day,entry:state.entry}]};
        }
        return route.fulfill({json:{success:true,data}});
      });
      await page.goto(origin+'/senior-wellness?section=hydration&water=250');
      const water = page.getByLabel('Water to add (ml)');
      await page.locator('#hydration').waitFor();
      assert.equal(await water.inputValue(), '250');
      const button = name => page.getByRole('button',{name,exact:true});
      const go = async (name,id) => {
        await page.getByRole('navigation',{name:'Wellbeing sections'}).getByRole('link',{name,exact:true}).click();
        await page.locator('#'+id).waitFor();
        assert.equal(new URL(page.url()).searchParams.get('section'), id);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
      };
      assert.equal(writes.length,0);
      if (signedIn) {
        await button('Add water').click();
        await page.getByText('350 ml',{exact:true}).first().waitFor();
        assert.deepEqual(writes[0],{day:state.day,entry:{sleepHours:7,waterMl:350,completed:['stretch']}});
      } else assert.equal(await button('Add water').count(),0);
      await button('Large text').click();
      await go('Movement','senior-exercises');
      await page.getByText(/Chair yoga/).first().waitFor();
      await go('Nutrition','senior-nutrition');
      await page.getByText('Personal settings',{exact:true}).click();
      await page.getByLabel('Diabetes',{exact:true}).check();
      await page.getByText(/non-starchy/).first().waitFor();
      await go('Sleep','sleep');
      if (signedIn) {
        fail = true;
        await page.getByLabel('Hours slept').fill('8');
        await button('Save sleep').click();
        await page.getByText(/Could not save/).waitFor();
        fail = false;
        await button('Save sleep').click();
        await page.getByText('Sleep saved.').waitFor();
        assert.equal(state.entry.sleepHours,8);
      }
      await go('Routine','routine');
      if (signedIn) {
        await page.getByLabel('Call a friend').check();
        await button('Save routine').click();
        await page.getByText('Routine saved.').waitFor();
        assert(state.entry.completed.includes('stretch') && state.entry.completed.length === 2);
        await button('Add reminder').click();
        await page.getByLabel('Reminder name').fill('Read a book');
        await page.getByLabel('Reminder time').fill(await page.evaluate(()=>new Date().toTimeString().slice(0,5)));
        await button('Save settings').click();
        await page.getByText(/Reminder: Read a book/).waitFor();
        assert.equal(state.profile.largeText,true);
        assert.deepEqual(state.profile.conditions,['Diabetes']);
        assert(!('entry' in writes.at(-1)));
        await page.reload();
        await page.getByText(/Reminder: Read a book/).waitFor();
        assert(await page.getByLabel('Call a friend').isChecked());
        await page.setViewportSize({width:1280,height:860});
        await page.evaluate(() => {
          localStorage.removeItem('fitlife_token');
          window.dispatchEvent(new StorageEvent('storage',{key:'fitlife_token'}));
        });
        await page.getByText(/Account changed/).waitFor();
        assert.equal(await page.getByText(/Reminder: Read a book/).count(),0);
      } else assert.equal(reads+writes.length,0);
      assert.deepEqual(errors,[]);
      await page.close();
    }
    console.log('Senior wellbeing: guest and authenticated API fixture checks passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

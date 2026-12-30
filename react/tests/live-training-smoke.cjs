const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const camera = require('./camera-fixture.cjs');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
(async () => {
 const browser = await chromium.launch({args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 try {
  const page = await browser.newPage({ viewport:{width:390,height:844} });
  page.setDefaultTimeout(9000);
  const errors = [];
  page.on('pageerror', e => errors.push(console.log(e.message)));
  await page.addInitScript(camera,'live');
  let remote = {revision:1,journal:{day:'2026-12-17',history:[],restSeconds:60,restUntil:null,exercises:[{id:'s',name:'Barbell Squat',sets:2,reps:1,logs:[]}]}};
  let conflict = false;
  await page.route('**/*',route=>{
    const req=route.request(); const url = new URL(req.url());
    if(url.origin!==origin) return route.abort();
    if(!url.pathname.startsWith('/api/')) return route.continue();
    const reply=data=>route.fulfill({json:{success:true,data}});
    if(url.pathname.endsWith('/me')) return reply({user:{id:'test-owner'}});
    if(url.pathname.endsWith('/journal')){
      if(req.method()==='PUT') {
        const body=req.postDataJSON();
        if(conflict || body.revision!==remote.revision) return route.fulfill({status:409,json:{success:false}});
        assert.doesNotMatch(JSON.stringify(body),/landmarks|image|video/);
        remote={revision:remote.revision+1,journal:body.journal};
      }
      return reply(remote);
    }
    return reply({id:'saved'});
  });
  await page.goto(origin+'/workout');
  const button=name=>page.getByRole('button',{name,exact:true});
  await button('Train with Coach').click();
  const dialog=page.getByRole('dialog');
  await dialog.locator('select').first().selectOption('squat');
  await button('Start camera').click();
  await button('Pause').waitFor();
  await page.evaluate(()=>{coachFixture.squatFrame=0;});
  await dialog.getByText(/1 \/ 2 sets/).waitFor().catch(async error => { console.log(await dialog.innerText()); throw error; });
  await dialog.getByRole('timer').waitFor();
  await button('End session').click();
  await button('Save session').click();
  await button('Saved').waitFor();
  await page.keyboard.press('Escape');
  await page.getByText(/Training synced/).waitFor();
  assert.equal(remote.journal.exercises[0].logs.length,1);
  assert.equal(remote.journal.exercises[0].logs[0].weight,null);
  await page.reload();
  await button('Resume workout').click();
  assert.equal(await page.getByRole('progressbar').getAttribute('value'),'1');
  conflict=true;
  await button('Undo last set').click();
  await button('Load server copy').waitFor();
  assert.equal(remote.journal.exercises[0].logs.length,1);
  await button('Load server copy').click();
  await page.getByText(/Training synced/).waitFor();
  assert.equal(await page.getByRole('progressbar').getAttribute('value'),'1');
  assert.deepEqual(errors,[]);
  console.log('PASS scripted camera to training, rest, no replay, reload, conflict recovery');
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
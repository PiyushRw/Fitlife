const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const url = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
  const browser = await chromium.launch();
  try {
    for (const width of [1440, 768, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, serviceWorkers: 'block', deviceScaleFactor: 1 });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(origin => {
        if (location.origin === origin) localStorage.setItem('fitlife_token', 'browser-fixture-only');
      }, url);
      const response = (calories) => ({
        totalNutrients: { calories, protein: 0, carbohydrates: 20, fats: 0 },
        targetNutrients: { calories: 2000, protein: 150, carbohydrates: 250, fats: 65 },
        progress: { calories: 6, protein: 0, carbohydrates: 8, fats: 0 },
        remaining: { calories: 1875, protein: 150, carbohydrates: 230, fats: 65 }
      });
      let attempts = 0;
      let emptyPlan = false;
      let release;
      const pending = new Promise(resolve => { release = resolve; });
      await page.route('**/*', async route => {
        const target = new URL(route.request().url());
        if (!target.pathname.startsWith('/api/')) return target.origin === url ? route.continue() : route.abort();
        const success = data => route.fulfill({ json: { success: true, data } });
        switch (target.pathname) {
          case '/api/v1/auth/me': return success({ user: { _id: 'fixture-user', firstName: 'Fixture' } });
          case '/api/v1/nutrition/latest-ai-plan': return success({ title: 'Fixture plan', targetCalories: 2000, meals: emptyPlan ? [] : [{ meals: [{ name: 'Fixture oats', type: 'breakfast', totalNutrients: { calories: 125, protein: 0, carbohydrates: 20, fats: 0 } }] }] });
          case '/api/v1/nutrition/daily-intake/today': return success({ ...response(0), consumedFoods: [{ foodName: 'Morning tea', mealType: 'breakfast', nutrients: { calories: 0 } }] });
          case '/api/v1/nutrition/analyze-food': return success({ foodItem: { name: 'Fixture soup', nutrients: { calories: 0, protein: 0, carbohydrates: 0, fats: 0, sugar: 0 } } });
          case '/api/v1/nutrition/daily-intake/add-food':
            attempts++;
            if (attempts === 1) {
              await pending;
              return route.fulfill({ status: 503, json: { success: false, error: 'Fixture unavailable' } });
            }
            return success({ dailyIntake: response(125) });
          default: return success({});
        }
      });
      await page.goto(`${url}/nutrition`);
      await page.getByText('Fixture oats', { exact: true }).waitFor({ timeout: 8000 });
      const resources = page.getByRole('region', { name: 'Nutrition resources' });
      await resources.getByRole('heading', { name: 'Nutrition resources' }).waitFor();
      if (width === 320 || width === 768) await page.getByRole('switch', {name:'Light theme'}).click();
      assert.equal(await resources.locator('.swiper').count(), 0);
      await resources.locator('img').evaluate(img => { img.loading='eager'; return img.decode(); });
      if (process.env.FITLIFE_CAPTURE_DIR) await resources.screenshot({path:`${process.env.FITLIFE_CAPTURE_DIR}/food-guide-${width}.png`});
      for (const name of ['Salmon' ,'Spinach','Greek Yogurt','Sweet Potatoes','Blueberries','Quinoa']) {
        const item = resources.locator('summary').filter({hasText:name});
        await item.press('Enter');
        await resources.locator('details[open] p').waitFor();
        assert.equal(await resources.locator('details[open]').count(),1);
        assert.ok(await item.evaluate(el=>el.offsetHeight>=44 && el.scrollWidth<=el.clientWidth));
      }
      await resources.locator('details[open] summary').press('Space');
      assert.equal(await resources.locator('details[open]').count(),0);
      const diary = page.getByRole('region', { name: 'Meal diary' });
      await diary.getByText('Morning tea').waitFor({ timeout: 3000 });
      const intake = page.getByRole('region', { name: 'Daily intake' });
      assert.ok((await intake.boundingBox()).y < (await diary.boundingBox()).y);
      assert.ok((await diary.boundingBox()).y < (await page.locator('#saved-meals').boundingBox()).y);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const account = page.getByRole('button', { name: 'Fixture', exact: true });
      await account.press('Enter');
      const preferences = page.getByRole('banner').getByRole('link', { name: 'Preferences', exact: true });
      await preferences.waitFor();
      assert.equal(await account.getAttribute('aria-expanded'), 'true');
      await preferences.press('Escape');
      await preferences.waitFor({ state: 'hidden' });
      assert.equal(await account.getAttribute('aria-expanded'), 'false');
      assert.ok(await account.evaluate(button => button === document.activeElement));
      const eaten = page.getByRole('button', { name: 'Log Fixture oats' });
      await eaten.focus();
      await eaten.press('Enter');
      assert.equal(await eaten.isDisabled(), true);
      release();
      await page.getByText('Could not log food. Please try again.', { exact: true }).waitFor({ timeout: 5000 });
      const sent = page.waitForRequest(req => req.url().endsWith('/api/v1/nutrition/daily-intake/add-food'));
      await eaten.click();
      const { foodName, mealType, nutrients } = (await sent).postDataJSON();
      assert.deepEqual({ foodName, mealType, calories: nutrients.calories, protein: nutrients.protein, fats: nutrients.fats },
        { foodName: 'Fixture oats', mealType: 'breakfast', calories: 125, protein: 0, fats: 0 });
      await page.getByText('Logged Fixture oats.', { exact: true }).waitFor({ timeout: 5000 });
      await page.getByText('Calories', { exact: true }).first().locator('..').getByText('125', { exact: true }).waitFor({ timeout: 5000 });
      await diary.getByText('Fixture oats').waitFor();
      await diary.getByText('Morning tea').waitFor();
      assert.equal(attempts, 2);
      await page.getByRole('link', {name: 'Log from a photo', exact: true}).click();
      await page.getByLabel('Choose Food Photo').setInputFiles({ name: 'fixture.png', mimeType: 'image/png',
        buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0eYAAAAASUVORK5CYII=', 'base64') });
      await page.getByRole('button', { name: 'Analyze Food', exact: true }).click();
      await page.locator('#food-photo').getByText('0 kcal', { exact: true }).waitFor({ timeout: 5000 });
      const photoRequest = page.waitForRequest(req => req.url().endsWith('/api/v1/nutrition/daily-intake/add-food'));
      await page.getByRole('button', { name: 'Add to Daily Intake' }).click();
      const photo = (await photoRequest).postDataJSON();
      assert.equal(photo.foodName, 'Fixture soup');
      assert.equal(photo.mealType, 'snack');
      assert.equal(photo.nutrients.calories, 0);
      await page.getByText('Logged Fixture soup.', { exact: true }).waitFor({ timeout: 5000 });
      await diary.getByText('Fixture soup').waitFor();
      assert.equal(attempts, 3);
      const quick = page.getByRole('form', { name: 'Quick log' });
      await page.getByRole('link', { name: 'Quick log' }).click();
      await quick.getByLabel('Food name').fill('  Rice  ');
      await quick.getByLabel('Meal type').selectOption('lunch');
      await quick.getByLabel('Calories').fill('-1');
      await quick.getByRole('button', { name: 'Add food' }).click();
      assert.equal(attempts, 3);
      await quick.getByLabel('Calories').fill('210');
      await quick.getByText('Add macros').click();
      await quick.getByLabel('Protein').fill('4.5');
      const manual = page.waitForRequest(req => req.url().endsWith('/daily-intake/add-food'));
      await quick.getByRole('button', { name: 'Add food' }).click();
      assert.deepEqual((await manual).postDataJSON(), { foodName: 'Rice', mealType: 'lunch', nutrients: { calories: 210, protein: 4.5 } });
      await diary.getByText('Rice', { exact: true }).waitFor();
      assert.equal(await quick.getByLabel('Food name').inputValue(), '');
      assert.equal(attempts, 4);
      assert.deepEqual(errors, []);
      const layout = await page.evaluate(() => ({
        width: innerWidth,
        scroll: document.documentElement.scrollWidth,
        over: [...document.querySelectorAll('body *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 10).map(el => [el.tagName, el.className, Math.round(el.getBoundingClientRect().right)])
      }));
      assert.ok(layout.scroll <= layout.width, JSON.stringify(layout));
      emptyPlan = true;
      await page.reload();
      await page.getByText('No saved meals in this plan.', { exact: false }).waitFor({ timeout: 5000 });
      assert.equal(await page.getByRole('button', { name: /^Log / }).count(), 0);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}px: diary, quick log, account keyboard controls, pending, retry, meal + photo payloads, zero values, confirmation, totals, empty plan, no page exceptions; scroll width ${layout.scroll}px`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
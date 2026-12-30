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
      const videoQueries = [];
      const loadedCoach = [];
      let historyRequests = 0;
      let sentFood;
      let state = { _id: 'journal-fixture', firstName: 'Fixture', goal: 'Build strength', rest: 8 };
      page.on('request', request => {
        if (/(?:\/form-coach\/FormCoach\.jsx|\/assets\/FormCoach\.[\w-]+\.js)$/.test(new URL(request.url()).pathname)) loadedCoach.push(request.url());
      });
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(value => { localStorage.setItem('fitlife_token', value); }, token);
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (!url.pathname.startsWith('/api/')) return url.origin === origin ? route.continue() : route.abort();
        const options = { headers: { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' } };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...options.headers, 'access-control-allow-methods': 'GET, PUT, POST', 'access-control-allow-headers': 'content-type, authorization' } });
        const reply = data => route.fulfill({ ...options, json: { success: true, data } });
        if (url.pathname === '/api/v1/auth/me') return reply({ user: state });
        if (url.pathname === '/api/v1/users/profile') {
          state = { ...state, ...route.request().postDataJSON() };
          return reply({ user: state });
        }
        if (url.pathname === '/api/v1/workouts/form-coach/sessions') {
          assert.equal(route.request().headers().authorization, `Bearer ${token}`);
          historyRequests++;
          if (url.searchParams.get('offset') === '5') {
            if (historyRequests === 2) return route.fulfill({ ...options, status: 503 });
            return reply([{ id: 'older', createdAt: '2026-11-01T12:00:00Z', durationSeconds: 70, exercises: { plank: { holdSeconds: 57, sets: 1, issues: {} } } }]);
          }
          return reply([{ id: 'session-one', createdAt: '2026-12-09T12:00:00Z', durationSeconds: 79, exercises: {
            squat: { reps: 8, incompleteReps: 1, issueReps: 2, sets: 2, holdSeconds: 0, issues: { 'Slow down': 2 } },
            plank: { reps: 0, incompleteReps: 0, issueReps: 0, sets: 1, holdSeconds: 31, issues: {} },
          } }, ...Array.from({ length: 5 }, (_, i) => ({ id: `recent-${i}`, createdAt: '2026-12-08T12:00:00Z', durationSeconds: 60, exercises: { squat: { reps: 4, sets: 1, issues: {} } } }))]);
        }
        if (url.pathname === '/api/v1/workouts/form-coach/videos') {
          videoQueries.push(Object.fromEntries(url.searchParams));
          if (url.searchParams.get('exercise') === 'Plank') return reply({ videos: [{ id: 'ASdvN_XEl_c', title: 'Fixture plank form', channel: 'Fixture publisher' }], searchUrl: 'https://www.youtube.com/results?search_query=plank+form' });
          return route.fulfill({ ...options, status: 503 });
        }
        if (url.pathname === '/api/v1/nutrition/latest-ai-plan') return reply({ meals: [{ meals: [{ name: 'Fixture oats', type: 'breakfast', totalNutrients: { calories: 120 } }] }] });
        if (url.pathname === '/api/v1/nutrition/daily-intake/today') return reply({ totalNutrients: { calories: 120 }, targetNutrients: { calories: 1800 } });
        if (url.pathname === '/api/v1/nutrition/analyze-food') return reply({ foodItem: { name: 'Fixture soup', nutrients: { calories: 0, protein: 0, sugar: 0, carbohydrates: 0, fats: 0 } } });
        if (url.pathname === '/api/v1/nutrition/daily-intake/add-food') {
          sentFood = route.request().postDataJSON();
          return reply({ dailyIntake: { totalNutrients: { calories: 120 }, targetNutrients: { calories: 1800 } } });
        }
        if (url.pathname === '/api/v1/nutrition/plan-history') return reply([{ _id: 'old-meals', title: 'Fixture previous plan' }]);
        if (url.pathname === '/api/v1/ai-assistant/nutrition-recommendation') {
          assert.equal(route.request().postDataJSON().selectedDays, 3);
          return reply({ daysCount: 3, recommendation: { targetCalories: 1800, macroSplit: { protein: 25, carbohydrates: 50, fats: 25 }, dailyPlans: { day1: { breakfast: { name: 'Fixture first meal', calories: 0 } }, day2: { breakfast: { name: 'Fixture second meal', calories: 180 } } } } });
        }
        return route.fulfill({ ...options, status: 404, json: { success: false } });
      });

      await page.goto(`${origin}/workout`);
      await page.getByRole('heading', { name: 'Start a workout' }).waitFor();
      assert.equal(historyRequests, 0);
      assert.deepEqual(videoQueries, []);
      assert.deepEqual(loadedCoach, []);
      const coach = page.getByRole('button', { name: 'Open Form Coach' });
      await fits(page, coach);
      assert.equal(await page.getByRole('dialog').count(), 0);
      await page.getByRole('button', {name:'Add exercise'}).click();
      await page.getByLabel('Exercise name').fill('bench');
      await page.getByRole('button', {name:'Bench Press',exact:true}).click();
      await page.getByRole('button', {name:'Add to workout'}).click();
      await page.getByLabel('Weight (kg)').fill('15');
      await page.getByRole('button', {name:'Log set'}).press('Enter');
      await page.getByRole('timer').waitFor();
      assert.match(await page.getByRole('timer').innerText(), /Rest (1:00|0:5\d)/);
      await page.reload();
      await page.getByRole('button',{name:'Resume workout'}).click();
      assert.equal(await page.getByRole('progressbar', { name: 'Session completion' }).getAttribute('value'), '1');
      await page.getByRole('timer').waitFor();
      await page.getByRole('button', { name: 'Skip rest' }).click();
      await page.getByRole('timer').waitFor({ state: 'hidden' });
      await page.waitForFunction(() => document.activeElement?.textContent.includes('Log set'));
      await page.getByRole('button',{name:'Minimize workout'}).click();
      await page.getByText('Form Coach history', { exact: true }).click();
      await page.getByText('8 reps', { exact: false }).waitFor();
      await page.getByText('31 seconds', { exact: false }).waitFor();
      await page.getByText('Session details', { exact: true }).first().click();
      await page.getByText('2 sets · 1 incomplete · 2 reps with cues').waitFor();
      await page.getByText('Slow down × 2').waitFor();
      if (process.env.FITLIFE_CAPTURE_DIR) {
        await page.getByText('Form Coach history', {exact:true}).evaluate(el => el.scrollIntoView({block:'start'}));
        await page.screenshot({path:`${process.env.FITLIFE_CAPTURE_DIR}/history-${width}.png`});
      }
      const older = page.getByRole('button', { name: 'Older sessions' });
      await fits(page, older);
      await older.click();
      await page.getByRole('alert').filter({hasText: 'Could not load'}).waitFor();
      await page.getByText('8 reps', {exact:false}).waitFor();
      await page.getByRole('button', {name:'Retry',exact:true}).click();
      await page.getByText('Plank · 57 seconds').waitFor();
      assert.equal(await older.count(), 0);
      await page.getByRole('button', {name:'Newer sessions'}).click();
      await page.getByText('8 reps', {exact:false}).waitFor();
      await page.reload();
      await page.getByRole('heading', { name: 'Workout in progress' }).waitFor();
      await page.getByText('Exercise library', { exact: true }).click();
      await page.getByRole('button', { name: 'Plank', exact: true }).click();
      await page.getByRole('link', { name: 'Fixture plank form' }).waitFor();
      assert.deepEqual(videoQueries.at(-1), { exercise: 'Plank', equipment: 'bodyweight', cue: 'proper form' });
      await page.getByRole('button', { name: 'Barbell Squat', exact: true }).click();
      const link = page.getByRole('link', { name: 'Search on YouTube' });
      assert.match(new URL(await link.getAttribute('href')).searchParams.get('search_query'), /Barbell Squat barbell proper form/i);
      await page.getByRole('status').filter({ hasText: 'Video results unavailable' }).waitFor();
      assert.equal(await page.getByRole('link', { name: 'Fixture plank form' }).count(), 0);
      if (process.env.FITLIFE_COACH_SMOKE === '1') {
        await coach.click();
        const dialog = page.getByRole('dialog', { name: /Form Coach/i });
        await page.getByRole('button', { name: /Start camera/i }).waitFor();
        assert.ok(loadedCoach.length > 0);
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'hidden' });
        assert.ok(await coach.evaluate(el => el === document.activeElement));
      }

      await page.goto(`${origin}/profile`);
      await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
      const edit = page.getByRole('button', { name: 'Edit profile' });
      await fits(page, edit);
      assert.equal(await page.getByText('AI Health Score', { exact: true }).count(), 0);
      await edit.press('Enter');
      const profileDialog = page.getByRole('dialog', { name: 'Edit profile' });
      await profileDialog.getByLabel('Rest (hours)').fill('9');
      await profileDialog.getByRole('button', { name: 'Save' }).click();
      await profileDialog.waitFor({ state: 'hidden' });
      await page.getByText('Profile updated.').waitFor();
      assert.equal(state.rest, 9);
      await page.getByText('Profile metrics', { exact: true }).click();
      await page.getByText('9 hours').waitFor();
      state = { _id: 'another-account', firstName: 'Another' };
      await page.reload();
      await page.getByRole('heading', { name: 'Another' }).waitFor();
      await page.getByText('Profile metrics', {exact:true}).click();
      assert.equal(await page.getByText('9 hours').count(), 0);
      state = { _id: 'journal-fixture', firstName: 'Fixture', rest: 9 };

      await page.goto(`${origin}/nutrition`);
      await page.getByRole('button', { name: 'Log Fixture oats' }).waitFor();
      assert.equal(await page.getByText('Choose Food Photo').isVisible(), false);
      await page.getByRole('link', { name: 'Log from a photo', exact: true }).click();
      await fits(page, page.getByText('Choose Food Photo'));
      assert.equal(await page.getByRole('button', { name: 'Analyze Food' }).isDisabled(), true);
      await page.getByLabel('Choose Food Photo').setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aO7sAAAAASUVORK5CYII=', 'base64') });
      await page.getByRole('button', { name: 'Analyze Food' }).click();
      await page.locator('#food-photo').getByText('0 kcal', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Add to Daily Intake' }).click();
      await page.getByText('Logged Fixture soup.', { exact: true }).waitFor();
      assert.equal(sentFood.foodName, 'Fixture soup');
      assert.equal(sentFood.nutrients.calories, 0);
      await page.getByRole('link', { name: 'Build a meal plan', exact: true }).click();
      await fits(page, page.getByRole('button', { name: 'Generate Plan' }));
      await page.getByRole('button', { name: '3 Days', exact: true }).press('Enter');
      assert.equal(await page.getByRole('button', { name: '3 Days', exact: true }).getAttribute('aria-pressed'), 'true');
      await page.getByRole('button', { name: 'Generate Plan' }).click();
      const plan = page.getByRole('dialog', { name: 'Your 3-day meal plan' });
      await plan.getByText('Fixture first meal').waitFor();
      await plan.getByRole('button', { name: 'Next Day' }).click();
      await plan.getByText('Fixture second meal').waitFor();
      await page.keyboard.press('Escape');
      await plan.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Plan history' }).click();
      await page.getByRole('dialog', { name: 'Plan history' }).getByText('Fixture previous plan').waitFor();
      await page.keyboard.press('Escape');
      if (process.env.FITLIFE_CAPTURE_DIR) {
        for (const [path, heading] of [['profile', 'Profile'], ['workout', 'Training'], ['nutrition', 'Daily intake']]) {
          await page.goto(`${origin}/${path}`);
          await page.getByRole('heading', { name: heading, exact: true }).waitFor();
          await page.evaluate(() => document.fonts.ready);
          await page.screenshot({ path: `${process.env.FITLIFE_CAPTURE_DIR}/${path}-${width}.png`, fullPage: true });
        }
      }
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`PASS ${width}px: manual session and rest persistence, private history, contextual video results and fallback, profile edit, nutrition disclosure`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
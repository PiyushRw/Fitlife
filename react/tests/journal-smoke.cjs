const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';

async function fits(page, locator) {
  const viewport = page.viewportSize();
  const box = await locator.boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width + 0.5, JSON.stringify(box));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 390, 768, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      let exercisePayload;
      let planPayload;
      let workoutPayload;
      let acceptLogin = false;
      let savedMealsUnavailable = false;
      const user = {_id: 'fixture-user', firstName: 'Fixture'};
      const token = 'browser-fixture-only';
      await page.route('**/*', route => {
        const target = new URL(route.request().url());
        if (target.origin !== origin) return route.abort();
        if (!target.pathname.startsWith('/api/')) return route.continue();
        const success = data => route.fulfill({json: { success: true, data }});
        switch (target.pathname) {
          case '/api/v1/auth/login': return acceptLogin ? success({token, user})
            : route.fulfill({ status: 401, json: { success: false, message: 'Fixture sign-in declined' } });
          case '/api/v1/auth/register': return success({token, user});
          case '/api/v1/auth/me': return success({user});
          case '/api/v1/auth/google/start': {
            const flow = target.searchParams.get('flow');
            assert.match(flow, /^[\w-]{43}$/);
            return route.fulfill({status: 302, headers: {location: `${origin}/login#google_token=${token}&flow=${flow}`}});
          }
          case '/api/v1/workouts/exercises':
            exercisePayload = route.request().postDataJSON();
            return success({_id: 'fixture-exercise'});
          case '/api/v1/ai-assistant/public/exercise-recommendations':
            assert.equal(route.request().postDataJSON().muscleGroup, 'legs');
            return success({exercises: [{name: 'Fixture step up', instructions: 'Step slowly.'}]});
          case '/api/v1/ai-assistant/public/workout-plan':
            assert.ok(route.request().postDataJSON().goals.includes('Strength'));
            return success({workoutPlan: {overview: {}, exercises: [{name: 'Fixture wall sit', instructions: 'Use the wall.', targetMuscles: ['quads'], sets: 2, reps: '8', restTime: '30 seconds'}]}});
          case '/api/v1/workouts/ai-generate':
            workoutPayload = route.request().postDataJSON();
            return success({workout: {_id: 'fixture-workout'}, exercisesCount: 1});
          case '/api/v1/nutrition/plan-history': return success([{_id: 'plan-one', title: 'Fixture plan history', createdAt: '2026-01-01', goal: 'maintenance', targetCalories: 2000, macroSplit: {protein: 25}}]);
          case '/api/v1/ai-assistant/nutrition-recommendation':
            planPayload = route.request().postDataJSON();
            return success({ daysCount: 3, recommendation: { targetCalories: 2000, macroSplit: {protein: 25, carbohydrates: 50, fats: 25}, dailyPlans: {
              day1: {breakfast: { name: 'Fixture day one breakfast', calories: 300 }, snack1: {name: 'Fixture morning snack', calories: 0}},
              day2: {breakfast: { name: 'Fixture day two breakfast', calories: 320 }},
            } } });
          case '/api/v1/nutrition/latest-ai-plan': return savedMealsUnavailable
            ? route.fulfill({ status: 503, json: { success: false } })
            : success({title: 'Fixture meals', meals: [{meals: [{name: 'Fixture oats', type: 'breakfast', totalNutrients: {calories: 125}}]}]});
          case '/api/v1/nutrition/daily-intake/today': return success({totalNutrients: {calories: 125, protein: 0, carbohydrates: 20, fats: 0}, targetNutrients: {calories: 2000, protein: 150, carbohydrates: 250, fats: 65}, progress: {}, remaining: {}});
          default: return route.fulfill({ status: 404, json: { success: false } });
        }
      });

      await page.goto(origin);
      const home = page.getByRole('link', {name: 'FitLife home'});
      await home.waitFor();
      await page.keyboard.press('Tab');
      assert.ok(await home.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none'));
      await page.getByRole('link', {name: 'Sign in to build a plan'}).press('Enter');
      await page.waitForURL(`${origin}/login`);
      await page.getByRole('heading', {name: 'Sign in to FitLife'}).waitFor();
      await page.getByLabel('Email').fill('fixture@example.invalid');
      await page.getByLabel('Password', {exact: true}).fill('fixture-not-a-real-password');
      await page.getByRole('button', {name: 'Show password'}).press('Enter');
      assert.equal(await page.getByLabel('Password', {exact: true}).getAttribute('type'), 'text');
      await page.getByRole('button', {name: 'Sign in', exact: true}).click();
      await page.getByRole('alert').filter({hasText: 'Invalid email or password'}).waitFor();
      assert.equal(await page.getByLabel('Email').inputValue(), 'fixture@example.invalid');
      await page.getByRole('button', {name: 'Continue with Google'}).click();
      await page.waitForURL(`${origin}/today`);
      assert.equal(await page.evaluate(() => localStorage.getItem('fitlife_token')), token);
      assert.equal(new URL(page.url()).hash, '');
      await page.evaluate(() => localStorage.removeItem('fitlife_token'));
      await page.goto(`${origin}/login`);
      await page.getByRole('link', {name: 'Create an account'}).click();
      await page.getByRole('heading', {name: 'Create an account'}).waitFor();
      await fits(page, page.getByLabel('Name', {exact: true}));
      await page.getByLabel('Name', {exact: true}).fill('Fixture User');
      await page.getByLabel('Email').fill('fixture@example.invalid');
      await page.getByLabel('Password', {exact: true}).fill('fixture-not-a-real-password');
      await page.getByRole('button', {name: 'Create account'}).click();
      await page.waitForURL(`${origin}/welcome`);
      await page.getByRole('link', { name:'Personalize my plan' }).waitFor();
      assert.equal(await page.getByRole('link',{name:'Go to Today'}).getAttribute('href'),'/today');
      assert.equal(await page.evaluate(() => localStorage.getItem('fitlife_token')), token);
      await page.evaluate(() => localStorage.removeItem('fitlife_token'));
      await page.goto(`${origin}/login`);
      acceptLogin = true;
      await page.getByLabel('Email').fill('fixture@example.invalid');
      await page.getByLabel('Password', {exact: true}).fill('fixture-not-a-real-password');
      await page.getByRole('button', {name: 'Sign in', exact: true}).click();
      await page.waitForURL(`${origin}/today`);
      assert.equal(await page.evaluate(() => localStorage.getItem('fitlife_token')), token);

      await page.goto(`${origin}/workout`);
      await page.getByRole('heading', { name: 'Training', exact: true }).waitFor();
      const journal = page.getByRole('navigation', {name: 'Training journal'});
      if (width < 700) {
        const account = page.getByRole('button', {name: 'Fixture', exact: true});
        await account.press('Enter');
        const companion = page.getByRole('link', {name: 'AI Companion', exact: true});
        await companion.waitFor();
        await companion.press('Escape');
        assert.ok(await account.evaluate(el => el === document.activeElement));
      }
      const add = page.getByRole('button', {name: 'Add exercise', exact: true});
      await fits(page, add);
      await add.press('Enter');
      const dialog = page.getByRole('dialog', {name: 'Add exercise'});
      await dialog.waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({state: 'hidden'});
      assert.ok(await add.evaluate(el => el === document.activeElement));
      await add.click();
      await dialog.getByLabel('Exercise name').fill('squat');
      await dialog.getByRole('button', {name: 'Barbell Squat', exact: true}).click();
      await dialog.getByLabel('Sets', {exact: true}).fill('2');
      await dialog.getByLabel('Reps', {exact: true}).fill('8');
      await dialog.getByRole('button', {name: 'Add to workout', exact: true}).click();
      await dialog.waitFor({state: 'hidden'});
      assert.equal(exercisePayload.name, 'Barbell Squat');
      await page.getByLabel('Auto rest').selectOption('0');
      await page.getByLabel('Weight (kg)').fill('15');
      await page.getByRole('button', {name: 'Log set'}).click();
      await page.getByRole('button', {name: 'Log set'}).click();
      await page.getByText('2 / 2 sets').waitFor();
      await page.getByRole('button', {name: 'Finish workout'}).click();
      await page.getByText('Exercise library', {exact: true}).click();
      await page.getByRole('button', {name: /Muscle Group/}).press('ArrowDown');
      await page.getByRole('option', {name: 'Legs', exact: true}).click();
      await page.getByRole('button', {name: /Subgroup/}).press('ArrowDown');
      await page.getByRole('option', {name: 'Quads', exact: true}).click();
      await page.getByRole('button', {name: 'Leg Press', exact: true}).press('Enter');
      const videoSearch = async exercise => {
        const section = page.getByRole('region', { name: 'Exercise videos' });
        await section.getByRole('heading', { name: `Videos for ${exercise}`, exact: true }).waitFor();
        const url = new URL(await section.getByRole('link', { name: 'Search on YouTube' }).getAttribute('href'));
        assert.equal(url.origin, 'https://www.youtube.com');
        assert.ok(url.searchParams.get('search_query').toLowerCase().includes(exercise.toLowerCase()));
      };
      await videoSearch('Leg Press');
      await page.getByText('AI workout ideas', {exact: true}).click();
      await page.getByRole('button', {name: 'AI Recommendations'}).click();
      await videoSearch('Fixture step up');
      await page.getByRole('button', {name: 'AI Preferences'}).click();
      const preferences = page.getByRole('dialog', {name: 'AI workout preferences'});
      await preferences.getByRole('button', {name: 'Strength', exact: true}).click();
      const saved = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/workouts/ai-generate');
      await preferences.getByRole('button', {name: 'Generate AI Workout'}).click();
      assert.equal((await saved).status(), 200);
      assert.equal(workoutPayload.aiWorkoutData.exercises[0].name, 'Fixture wall sit');
      await videoSearch('Fixture wall sit');
      await journal.getByRole('link', {name: 'Nutrition'}).press('Enter');
      await page.waitForURL(`${origin}/nutrition`);
      await page.getByRole('heading', {name: 'Today’s nutrition', exact: true}).waitFor();
      await page.getByRole('link', {name: 'Log from a photo', exact: true}).click();
      await fits(page, page.getByText('Choose Food Photo', {exact: true}));
      assert.equal(await page.getByRole('button', {name: 'Analyze Food', exact: true}).isDisabled(), true);
      await page.getByRole('link', {name: 'Build a meal plan', exact: true}).click();
      const days = page.getByRole('button', {name: '3 Days', exact: true});
      await days.press('Enter');
      assert.equal(await days.getAttribute('aria-pressed'), 'true');
      const generate = page.getByRole('button', {name: 'Generate Plan', exact: true});
      await fits(page, generate);
      await generate.click();
      const plan = page.getByRole('dialog', {name: 'Your 3-day meal plan'});
      await plan.getByText('Fixture day one breakfast').waitFor();
      await plan.getByText('Fixture morning snack').locator('..').getByText('0 calories', {exact: true}).waitFor();
      assert.equal(planPayload.selectedDays, 3);
      await plan.getByRole('button', {name: 'Next Day'}).click();
      await plan.getByText('Fixture day two breakfast').waitFor();
      await page.keyboard.press('Escape');
      await plan.waitFor({state: 'hidden'});
      const historyButton = page.getByRole('button', {name: 'Plan history'});
      await historyButton.press('Enter');
      const history = page.getByRole('dialog', {name: 'Plan history'});
      await history.getByText('Fixture plan history').waitFor();
      await page.keyboard.press('Escape');
      await history.waitFor({state: 'hidden'});
      assert.ok(await historyButton.evaluate(el => el === document.activeElement));
      await fits(page, page.getByRole('button', {name: 'Log Fixture oats'}));
      savedMealsUnavailable = true;
      await page.reload();
      await page.getByRole('alert').filter({hasText: 'Could not load your saved meals'}).waitFor();
      savedMealsUnavailable = false;
      await page.getByRole('button', {name: 'Retry', exact: true}).click();
      await page.getByRole('button', {name: 'Log Fixture oats'}).waitFor();
      assert.deepEqual(errors, []);
      await page.close();
      console.log(`PASS ${width}px: keyboard navigation, auth failure and successful fixture login/register, exercise add/complete and dependent filters, nutrition controls and retry, no overflow or page exceptions`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
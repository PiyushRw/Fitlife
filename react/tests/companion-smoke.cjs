const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join } = require('node:path');
const { chromium } = require('playwright');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
const shots = process.env.FITLIFE_SCREENSHOTS;
const marker = 'private-fixture-response-do-not-log';
const secret = 'fixture-password-do-not-log';
const email = 'retry-fixture@example.invalid';

async function fits(page, locator) {
  await locator.waitFor();
  assert.ok(await locator.evaluate(el => el.scrollWidth <= el.clientWidth), `Clipped content: ${await locator.textContent()}`);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  if (width !== page.viewportSize().width) {
    const offenders = await page.evaluate(() => [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map(el => `${el.tagName}.${el.className}`));
    assert.equal(width, page.viewportSize().width, `${page.url()} overflows: ${offenders.join(', ')}`);
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 1440]) {
      const page = await browser.newPage({viewport: {width, height: width === 320 ? 640 : 900}, reducedMotion: 'reduce', serviceWorkers: 'block'});
      page.setDefaultTimeout(4000);
      const errors = [];
      const logs = [];
      const captures = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => {
        logs.push(message.text());
        captures.push(...message.args().map(arg => arg.jsonValue().catch(() => null)));
      });
      let failChat = false;
      let failClear = false;
      let accountHistory = [{_id: 'fixture-chat', type: 'fitness-advice', metadata: {title: 'Account training chat', question: 'Account question'}, content: {answer: 'Account saved reply'}, createdAt: '2025-01-01T12:00:00Z'}];
      const requests = [];
      const directProviderRequests = [];
      await page.route('**/*', async route => {
        const target = new URL(route.request().url());
        if (width === 320 && route.request().resourceType() === 'font') return route.abort();
        const success = data => route.fulfill({json: {success: true, data}});
        if (target.hostname === 'generativelanguage.googleapis.com') {
          directProviderRequests.push(target.hostname);
          return route.abort();
        }
        if (target.origin !== origin) return route.abort();
        if (!target.pathname.startsWith('/api/')) return route.continue();
        switch (target.pathname) {
          case '/api/v1/auth/login':
          case '/api/v1/auth/register':
            requests.push(route.request().postDataJSON());
            return route.fulfill({status: 503, json: {message: marker, token: marker}});
          case '/api/v1/auth/me': return success({user: {_id: 'fixture', firstName: 'Fixture', name: 'Fixture Athlete', email}});
          case '/api/v1/ai-assistant/chat-history':
            assert.ok(route.request().headers().authorization, 'Account history requires authorization');
            if (route.request().method() === 'DELETE') {
              if (failClear) return route.fulfill({status: 503, json: {message: marker}});
              accountHistory = [];
            } else assert.equal(route.request().method(), 'GET');
            return success(accountHistory);
          case '/api/v1/guide':
            if (!route.request().postDataJSON().save) {
              await new Promise(resolve=>setTimeout(resolve,450));
              if (failChat) return route.fulfill({status:503,json:{message:marker}});
              return success({advice:{answer:route.request().postDataJSON().question==='Retry quick chat'?'**Fixture quick reply**':'**Fixture companion reply**\n\nStart with two easy sessions this week. Leave a rest day between them.\n'+'longtoken'.repeat(20)}});
            }
            assert.ok(route.request().headers().authorization, 'Account advice requires authorization');
            assert.equal(route.request().postDataJSON().question, 'Account prompt');
            return success({advice: {answer: 'Account fixture advice'}});
          case '/api/v1/ai-assistant/public/workout-photo':
            assert.equal(route.request().postDataJSON().imageBase64, 'iVBORw0KGgo=');
            return success({exerciseIdentified: 'Fixture squat', formAnalysis: 'Steady', targetMuscles: ['legs'], overallRating: 'good'});
          case '/api/v1/ai-assistant/public/fitness-advice':
            await new Promise(resolve => setTimeout(resolve, 450));
            if (failChat) return route.fulfill({status: 503, json: {message: marker}});
            if (route.request().postDataJSON().question === 'Retry quick chat') return success({advice: {answer: '**Fixture quick reply**'}});
            return success({advice: {answer: `**Fixture companion reply**\n\nStart with two easy sessions this week. Leave a rest day between them.\n${'longtoken'.repeat(20)}`}});
          case '/api/v1/testimonials': return success([]);
          default: return success({});
        }
      });
      const screenshot = async name => {
        if (!shots) return;
        mkdirSync(shots, {recursive: true});
        await page.screenshot({path: join(shots, `${name}-${width}.png`), fullPage: true});
      };
      if (!process.env.FITLIFE_ONLY || process.env.FITLIFE_ONLY === 'auth') {
        for (const [path, submit] of [['/login', 'Sign in'], ['/register', 'Create account']]) {
          await page.goto(origin);
          await fits(page, page.getByRole('heading', {level: 1}));
          await page.getByRole('link', {name: 'Sign in to build a plan'}).press('Enter');
          await page.waitForURL(`${origin}/login`);
          if (path === '/register') {
            await page.getByRole('region', {name: 'Sign in to FitLife'})
              .getByRole('link', {name: 'Create an account', exact: true}).press('Enter');
          }
          if (path === '/register') await page.getByLabel('Name', {exact: true}).fill('Fixture Name');
          await page.getByLabel('Email', {exact: true}).fill(email);
          await page.getByLabel('Password', {exact: true}).fill(secret);
          await page.getByRole('button', {name: submit, exact: true}).press('Enter');
          await page.getByRole('alert').filter({hasText: /unavailable.*try again/i}).waitFor();
          assert.equal(await page.getByLabel('Email', {exact: true}).inputValue(), email);
          assert.equal(await page.getByLabel('Password', {exact: true}).inputValue(), secret);
          if (path === '/register') assert.equal(await page.getByLabel('Name', {exact: true}).inputValue(), 'Fixture Name');
          assert.equal(page.url(), origin + path);
          assert.equal(await page.evaluate(() => localStorage.getItem('fitlife_token')), null);
          assert.equal(await page.getByRole('button', {name: submit, exact: true}).isEnabled(), true);
          await page.getByRole('button', {name: submit, exact: true}).press('Enter');
          await page.getByRole('alert').filter({hasText: /unavailable.*try again/i}).waitFor();
          const logged = JSON.stringify([logs, await Promise.all(captures)]);
          assert.ok(![email, secret, marker, 'Fixture Name'].some(value => logged.includes(value)), 'Console exposed private fixture data');
        }
        assert.equal(requests.length, 4);
        assert.ok(requests.every(request => request.email === email && request.password === secret));
        console.log(`PASS ${width}px: auth 503, input retained, retry enabled, no session or sensitive logging`);
      }
      if (!process.env.FITLIFE_ONLY || process.env.FITLIFE_ONLY === 'chat') {
        await page.goto(`${origin}/ai-companion`);
        await fits(page, page.getByRole('heading', {level: 1, name: 'AI Companion'}));
        const composer = page.getByLabel('Your message', {exact: true});
        const send = page.getByRole('button', {name: 'Send', exact: true});
        const history = page.getByRole('region', {name: 'Conversation history'});
        const log = page.getByRole('log', {name: 'Conversation'});
        await history.getByRole('button', {name: 'New conversation'}).press('Enter');
        await page.getByRole('button', {name: 'Workout plan', exact: true}).press('Enter');
        assert.ok(await composer.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none'));
        await composer.press('Enter');
        await page.getByRole('status').filter({hasText: 'Waiting for a reply'}).waitFor();
        assert.equal(await send.isDisabled(), true);
        assert.equal(await history.getByRole('button', {name: 'New conversation'}).isDisabled(), true);
        await log.getByText('Fixture companion reply', {exact: true}).waitFor();
        await fits(page, log);
        await fits(page, log.getByText('Fixture companion reply', {exact: true}).locator('..'));
        await history.getByRole('button', {name: 'Create me a beginner workout', exact: true}).waitFor();
        await screenshot('companion');
        await page.reload();
        await history.getByRole('button', {name: 'Create me a beginner workout', exact: true}).press('Enter');
        await log.getByText('Fixture companion reply', {exact: true}).waitFor();
        failChat = true;
        await composer.fill('Keep this draft');
        await composer.press('Enter');
        await page.getByRole('alert').filter({hasText: /try again/i}).waitFor();
        assert.equal(await composer.inputValue(), 'Keep this draft');
        failChat = false;
        await composer.press('Enter');
        await page.getByRole('alert').waitFor({state: 'hidden'});
        await composer.fill('');
        await page.getByLabel('Workout photo', {exact: true}).setInputFiles({name: 'fixture-squat.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a', 'hex')});
        await page.getByText('fixture-squat.png', {exact: true}).waitFor();
        await send.press('Enter');
        await log.getByText(/Fixture squat/).waitFor();
        await history.getByRole('button', {name: 'Clear history'}).press('Enter');
        await page.getByRole('dialog', {name: 'Clear conversation history?'}).getByRole('button', {name: 'Keep history'}).press('Enter');
        await log.getByText(/Fixture squat/).waitFor();
        await history.getByRole('button', {name: 'Clear history'}).press('Enter');
        await page.getByRole('dialog').getByRole('button', {name: 'Clear history', exact: true}).press('Enter');
        await history.getByText('No saved conversations yet.').waitFor();

        await page.goto(origin);
        const launcher = page.getByRole('button', {name: 'AI assistant', exact: true});
        await launcher.press('Enter');
        const dialog = page.getByRole('dialog', {name: 'FitLife AI assistant'});
        const quickMessage = dialog.getByLabel('Your message', {exact: true});
        await dialog.waitFor();
        const close = dialog.getByRole('button', {name: 'Close dialog'});
        assert.ok(await close.evaluate(el => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none'));
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Shift+Tab');
        assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
        await fits(page, dialog);
        failChat = true;
        await quickMessage.fill('Retry quick chat');
        await quickMessage.press('Enter');
        await dialog.getByRole('alert').filter({hasText: /try again/i}).waitFor();
        assert.equal(await quickMessage.inputValue(), 'Retry quick chat');
        failChat = false;
        await quickMessage.press('Enter');
        await dialog.getByRole('log').getByText('Fixture quick reply', {exact: true}).waitFor();
        await screenshot('assistant');
        await page.keyboard.press('Escape');
        await dialog.waitFor({state: 'hidden'});
        assert.ok(await launcher.evaluate(el => el === document.activeElement));

        await page.evaluate(() => localStorage.setItem('fitlife_token', 'browser-fixture-only'));
        await page.goto(`${origin}/ai-companion-page.html`);
        await page.waitForURL(`${origin}/ai-companion`);
        await log.getByText('Account saved reply', {exact: true}).waitFor();
        await history.getByRole('button', {name: 'New conversation', exact: true}).press('Enter');
        await composer.fill('Account prompt');
        await composer.press('Enter');
        await log.getByText('Account fixture advice', {exact: true}).waitFor();
        failClear = true;
        await history.getByRole('button', {name: 'Clear history'}).press('Enter');
        await page.getByRole('dialog').getByRole('button', {name: 'Clear history', exact: true}).press('Enter');
        await history.getByRole('alert').filter({hasText: /try again/i}).waitFor();
        await log.getByText('Account fixture advice', {exact: true}).waitFor();
        failClear = false;
        await history.getByRole('button', {name: 'Clear history'}).press('Enter');
        await page.getByRole('dialog').getByRole('button', {name: 'Clear history', exact: true}).press('Enter');
        await history.getByText('No saved conversations yet.').waitFor();
        await page.reload();
        await history.getByText('No saved conversations yet.').waitFor();
        assert.deepEqual(directProviderRequests, []);
        console.log(`PASS ${width}px: guest and account history, keyboard, pending, retry, photo fixture; quick chat focus trap, Escape, retry and viewport fit`);
      }
      if (!process.env.FITLIFE_ONLY || process.env.FITLIFE_ONLY === 'legacy') {
        await page.goto(`${origin}/contact`);
        await page.evaluate(() => localStorage.setItem('fitlife_token', 'browser-fixture-only'));
        const routes = ['contact', 'faq', 'privacy', 'terms', 'testimonials', 'senior-wellness', 'profile', 'preference', 'preferences', 'onboarding', 'signout', 'welcome', 'test'];
        for (const path of routes) {
          await page.goto(`${origin}/${path}`);
          await fits(page, page.getByRole('main').getByRole('heading', {level: 1}));
          assert.equal(new URL(page.url()).pathname, `/${path}`);
          if (path === 'faq') {
            const question = page.getByRole('main').getByRole('button').first();
            await question.press('Enter');
            assert.equal(await question.getAttribute('aria-expanded'), 'true');
          }
          if (path === 'onboarding') await page.getByLabel("What's your name?").waitFor();
          if (['contact', 'faq', 'profile', 'preference', 'onboarding', 'senior-wellness', 'testimonials', 'privacy'].includes(path)) await screenshot(path);
        }
        console.log(`PASS ${width}px: ${routes.length} routes render a main heading without overflow; FAQ keyboard disclosure and onboarding name label`);
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
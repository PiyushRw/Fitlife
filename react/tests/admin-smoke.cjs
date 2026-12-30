const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.FITLIFE_TEST_ORIGIN || 'http://127.0.0.1:4177';
const admin = { id: 'operator', firstName: 'Operator', isAdmin: true };
const customer = { id: 'customer', firstName: 'Customer', isAdmin: false };
const fixture = { id: 'member', firstName: 'Fixture', lastName: 'Member', email: 'member@example.test', isAdmin: false, isActive: true };

(async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [320, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
      page.setDefaultTimeout(7000);
      let identity = customer;
      let adminRequests = 0;
      let events = [];
      let denyStatus = true;
      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin || route.request().resourceType() === 'font') return route.abort();
        if (!url.pathname.startsWith('/api/')) return route.continue();
        const success = data => route.fulfill({ json: { success: true, data } });
        if (url.pathname.startsWith('/api/v1/admin/')) ++adminRequests;
        switch (url.pathname) {
          case '/api/v1/auth/login': return success({ user: identity, token: 'fixture-token' });
          case '/api/v1/auth/me': return success({ user: identity });
          case '/api/v1/auth/google/start': return route.fulfill({ status: 302, headers: {
            location: `${origin}/login#google_token=fixture-token&flow=${url.searchParams.get('flow')}`,
          } });
          case '/api/v1/admin/summary': return success({ users: 2, activeUsers: fixture.isActive ? 2 : 1, disabledUsers: fixture.isActive ? 0 : 1, workouts: 7, nutritionPlans: 3, contactMessages: 1 });
          case '/api/v1/admin/users': return success({ users: [fixture, { ...fixture, ...admin, email: 'operator@example.test', isActive: true }], total: 2 });
          case '/api/v1/admin/audit': return success({ events, total: events.length });
          case '/api/v1/admin/users/member/status': {
            assert.equal(route.request().method(), 'PATCH');
            assert.deepEqual(route.request().postDataJSON(), { isActive: !fixture.isActive });
            if (denyStatus) return route.fulfill({ status: 503, json: { success: false } });
            events = [{ id: 'event', actorId: admin.id, targetId: fixture.id, actorEmail: 'operator@example.test', targetEmail: fixture.email, beforeActive: fixture.isActive, afterActive: !fixture.isActive, createdAt: '2026-12-09T12:00:00Z' }];
            fixture.isActive = !fixture.isActive;
            return success({ user: fixture });
          }
          default: return route.fulfill({ status: 404, json: { success: false } });
        }
      });
      await page.goto(`${origin}/admin`);
      await page.waitForURL(`${origin}/login`);
      await page.evaluate(() => localStorage.setItem('fitlife_token', 'fixture-token'));
      await page.goto(`${origin}/admin`);
      await page.waitForURL(`${origin}/profile`);
      assert.equal(adminRequests, 0);
      await page.evaluate(() => localStorage.removeItem('fitlife_token'));
      identity = admin;
      await page.goto(`${origin}/login`);
      await page.getByLabel('Email').fill('operator@example.test');
      await page.getByLabel('Password', { exact: true }).fill('fixture-password');
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await page.waitForURL(`${origin}/admin`);
      const heading = page.getByRole('heading', { name: 'Admin dashboard' });
      await heading.waitFor();
      assert.equal(await page.getByRole('link', { name: 'FitLife home' }).count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await heading.evaluate(el => el.scrollWidth <= el.clientWidth));
      assert.equal(await page.getByRole('button', { name: /disable operator/i }).count(), 0);
      const action = page.getByRole('button', { name: 'Disable member@example.test' });
      await action.press('Enter');
      await page.getByRole('alert').waitFor();
      await action.waitFor();
      denyStatus = false;
      await action.click();
      await page.getByRole('button', { name: 'Enable member@example.test' }).waitFor();
      await page.getByText('Active → Disabled', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Enable member@example.test' }).click();
      await page.getByText('Disabled → Active', { exact: true }).waitFor();
      await page.evaluate(() => localStorage.removeItem('fitlife_token'));
      await page.goto(`${origin}/login`);
      await page.getByRole('button', { name: 'Continue with Google' }).click();
      await page.waitForURL(`${origin}/admin`);
      assert.equal(new URL(page.url()).hash, '');
      await page.close();
    }
  } finally { await browser.close(); }
  console.log('Admin smoke passed at 320 and 1440 CSS pixels');
})().catch(error => { console.error(error); process.exitCode = 1; });

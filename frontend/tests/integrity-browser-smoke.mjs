import { chromium, expect as baseExpect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const expect = baseExpect.configure({ timeout: 15000 });
const base = process.env.UI_BASE_URL,
  artifacts = process.env.UI_ARTIFACT_DIR;
if (!base || !artifacts || !process.env.UI_ADMIN_PASSWORD)
  throw new Error('Use run_browser_smoke.py --suite integrity.');
const browser = await chromium.launch({
  channel: process.env.UI_BROWSER === 'chromium' ? undefined : process.env.UI_BROWSER,
  headless: true,
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
const email = `integrity-${Date.now()}@example.test`,
  password = process.env.UI_PASSWORD;
let checks = 0;
const pass = (label) => console.log(`INTEGRITY PASS ${++checks}: ${label}`);
async function request(method, endpoint, data, token) {
  const response = await context.request.fetch(`${base}/api/v1${endpoint}`, {
    method,
    data,
    headers: { Connection: 'close', ...(token && { Authorization: `Bearer ${token}` }) },
  });
  if (!response.ok())
    throw new Error(`Integrity fixture ${endpoint} returned ${response.status()}`);
  return (await response.json()).data;
}
async function login(address, secret) {
  await page.goto(`${base}/login`);
  await page.getByLabel('Email address', { exact: true }).fill(address);
  await page.getByLabel('Password', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
try {
  await mkdir(artifacts, { recursive: true });
  await request('POST', '/auth/register', {
    name: 'Integrity Student',
    email,
    password,
    password_confirmation: password,
  });
  await login(email, password);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(`${base}/exams/2`);
  await expect(page.getByText(/Tab changes, fullscreen exits/)).toBeVisible();
  await page.getByRole('button', { name: 'Start examination', exact: true }).click();
  await page.getByRole('button', { name: 'Begin examination', exact: true }).click();
  await expect(page).toHaveURL(/\/attempts\/\d+$/);
  const attempt = page.url().match(/attempts\/(\d+)/)[1];
  await expect(page.getByRole('region', { name: 'Examination activity' })).toBeVisible();
  const prompt = page.locator('.question-prompt');
  for (const type of ['copy', 'cut', 'paste', 'contextmenu']) {
    const prevented = await prompt.evaluate((element, eventType) => {
      const event = new Event(eventType, { bubbles: true, cancelable: true });
      element.dispatchEvent(event);
      return event.defaultPrevented;
    }, type);
    expect(prevented).toBe(true);
  }
  await expect(
    page.getByText(/Copy, cut, and paste|context menu is disabled/).last(),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => JSON.parse(sessionStorage.getItem('commerce.session.v1'))))
          .access_token,
    )
    .toBeTruthy();
  const token = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('commerce.session.v1')).access_token,
  );
  const summary = () => request('GET', `/attempts/${attempt}/integrity`, undefined, token);
  await expect.poll(async () => (await summary()).counts.copy_blocked).toBe(2);
  expect((await summary()).counts.paste_blocked).toBe(1);
  expect((await summary()).counts.context_menu_blocked).toBe(1);
  pass('Copy, cut, paste, and right-click are prevented and confirmed in server counts');
  const enter = page.getByRole('button', { name: 'Enter fullscreen', exact: true });
  await expect(enter).toBeVisible();
  await enter.click();
  await expect(enter).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await page.evaluate(() => document.exitFullscreen());
  await expect(
    page.getByText('Fullscreen was exited. Return to fullscreen when you are ready.', {
      exact: true,
    }),
  ).toBeVisible();
  await expect.poll(async () => (await summary()).counts.fullscreen_exit).toBe(1);
  pass('An actual browser fullscreen entry/exit produces one recorded warning');
  // Some headless browsers keep every tab visible. Report that limit explicitly rather than
  // pretending an actual tab switch occurred; then exercise the handler with an explicit simulation.
  const background = await context.newPage();
  await background.goto('about:blank');
  await background.bringToFront();
  const nativeVisibility = await page.evaluate(() => document.hidden);
  await page.bringToFront();
  await background.close();
  if (!nativeVisibility) {
    await page.evaluate(() => {
      try {
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'hidden', { configurable: true, value: false });
        document.dispatchEvent(new Event('visibilitychange'));
      } finally {
        delete document.hidden;
      }
    });
    console.log(
      'VERIFICATION LIMIT: native background-tab visibility is unavailable in this headless browser; the visibility handler is exercised using an explicit simulation.',
    );
  }
  await expect.poll(async () => (await summary()).counts.tab_hidden).toBeGreaterThanOrEqual(1);
  pass(
    nativeVisibility
      ? 'A real tab switch records a visibility warning'
      : 'Simulated visibility transitions reach the server; native tab switching remains a manual check',
  );
  // Queue an event with the network intercepted, reload, then confirm the same UUID reaches the server once.
  await page.route('**/attempts/*/events', (route) => route.abort('failed'));
  await prompt.evaluate((element) =>
    element.dispatchEvent(new Event('paste', { bubbles: true, cancelable: true })),
  );
  await expect(page.getByText(/Activity logging could not be confirmed/)).toBeVisible();
  const persisted = await page.evaluate(() =>
    Object.entries(sessionStorage)
      .filter(([key]) => key.startsWith('commerce.integrity.v1:'))
      .flatMap(([, value]) => JSON.parse(value)),
  );
  expect(persisted.some((event) => event.event_type === 'paste_blocked')).toBe(true);
  await page.unroute('**/attempts/*/events');
  await page.reload();
  await expect.poll(async () => (await summary()).counts.paste_blocked).toBe(2);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Examination activity' })).toBeVisible();
  expect((await summary()).counts.paste_blocked).toBe(2);
  await page.setViewportSize({ width: 375, height: 812 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
  await page.screenshot({
    path: path.join(artifacts, 'integrity-exam-mobile.png'),
    fullPage: true,
  });
  pass(
    'An offline event survives refresh and is acknowledged once, with a responsive warning panel',
  );
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Submit examination', exact: true }).click();
  await page.getByRole('button', { name: 'Save and submit', exact: true }).click();
  await expect(page).toHaveURL(/\/result$/);
  await expect(page.getByRole('heading', { name: 'Answer review' })).toBeVisible();
  const outside = await page.locator('h1').evaluate((element) => {
    const event = new Event('copy', { bubbles: true, cancelable: true });
    element.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(outside).toBe(false);
  pass('Submission remains available and clipboard restrictions are removed on the result page');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(process.env.UI_ADMIN_EMAIL, process.env.UI_ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(`${base}/admin/results/${attempt}`);
  await expect(page.getByRole('heading', { name: 'Recorded examination activity' })).toBeVisible();
  await expect(page.getByText('Copy or cut blocked', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Browser-reported signals are context for review.', { exact: false }),
  ).toBeVisible();
  await page.screenshot({
    path: path.join(artifacts, 'integrity-admin-review.png'),
    fullPage: true,
  });
  expect(errors).toEqual([]);
  pass(
    'Admin review shows confirmed activity counts alongside the unchanged grade, without browser errors',
  );
  console.log(`${checks} integrity browser scenarios passed.`);
} catch (error) {
  await page.screenshot({ path: path.join(artifacts, 'integrity-failure.png'), fullPage: true });
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}

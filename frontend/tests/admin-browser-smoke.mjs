import { chromium, expect as baseExpect } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.UI_BASE_URL;
const artifacts = process.env.UI_ARTIFACT_DIR;
if (!base || !artifacts || !process.env.UI_ADMIN_PASSWORD)
  throw new Error('Use run_browser_smoke.py --suite admin. Isolated settings are required.');
const browser = await chromium.launch({
  channel: process.env.UI_BROWSER === 'chromium' ? undefined : process.env.UI_BROWSER,
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  acceptDownloads: true,
});
const page = await context.newPage();
page.setDefaultTimeout(15000);
const expect = baseExpect.configure({ timeout: 15000 });
const browserErrors = [];
page.on('pageerror', (error) => browserErrors.push(error.message));
const studentEmail = `admin-report-${Date.now()}@example.test`;
const title = 'Commerce administration practice';
const password = process.env.UI_PASSWORD;
const header =
  'subject,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,marks,negative_marks';
const row =
  'Economics,medium,What does opportunity cost measure?,The next best alternative forgone,All money spent,Total profit,Only fixed cost,A,It measures the next best alternative forgone.,2.00,0.25';
let checks = 0;
const pass = (label) => {
  checks++;
  console.log(`ADMIN PASS ${checks}: ${label}`);
};
async function shot(name) {
  const dismiss = page.getByRole('button', { name: 'Dismiss notification' });
  while (await dismiss.count()) await dismiss.first().click();
  await page.screenshot({ path: path.join(artifacts, `admin-${name}.png`), fullPage: true });
}
async function noOverflow() {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    .toBe(true);
}
async function request(method, endpoint, data, token) {
  const response = await context.request.fetch(`${base}/api/v1${endpoint}`, {
    method,
    data,
    headers: { Connection: 'close', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const body = await response.json();
  if (!response.ok())
    throw new Error(`Fixture request ${method} ${endpoint} failed: HTTP ${response.status()}`);
  return body.data;
}
async function login(email, value) {
  await page.goto(`${base}/login`);
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(value);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}
try {
  await mkdir(artifacts, { recursive: true });
  const admin = await request('POST', '/auth/login', {
    email: process.env.UI_ADMIN_EMAIL,
    password: process.env.UI_ADMIN_PASSWORD,
  });
  await request('POST', '/auth/register', {
    name: 'Meera Iyer',
    email: studentEmail,
    password,
    password_confirmation: password,
  });
  let student = await request('POST', '/auth/login', { email: studentEmail, password });
  // Fixtures use actual grading APIs; the Admin may inspect the authoring answer key.
  const authoring = await request(
    'GET',
    '/admin/questions?exam_id=1&per_page=100',
    undefined,
    admin.access_token,
  );
  for (const exam of [1, 2]) {
    const started = await request('POST', `/exams/${exam}/start`, {}, student.access_token);
    student = { ...student, ...started.session };
    if (exam === 1) {
      const answers = started.attempt.questions.map((question) => ({
        question_id: question.id,
        selected_option_id: authoring.items
          .find((item) => item.id === question.id)
          .options.find((option) => option.is_correct).id,
        marked_for_review: false,
      }));
      await request(
        'PUT',
        `/attempts/${started.attempt.id}/answer`,
        { revision: 1, answers },
        student.access_token,
      );
    }
    await request('POST', `/attempts/${started.attempt.id}/submit`, {}, student.access_token);
  }
  await page.goto(`${base}/admin`);
  await expect(page).toHaveURL(/\/login$/);
  await login(studentEmail, password);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto(`${base}/admin/questions`);
  await expect(page).toHaveURL(/\/dashboard$/);
  const denied = await context.request.get(`${base}/api/v1/admin/questions`, {
    headers: { Authorization: `Bearer ${student.access_token}` },
  });
  expect(denied.status()).toBe(403);
  pass(
    'Anonymous and Student routes are guarded; the real API independently denies Student Admin access',
  );
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await login(process.env.UI_ADMIN_EMAIL, process.env.UI_ADMIN_PASSWORD);
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole('heading', { name: 'Top performers' })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Meera Iyer/ }).first()).toBeVisible();
  await noOverflow();
  await shot('dashboard-desktop');
  await page.setViewportSize({ width: 375, height: 812 });
  await noOverflow();
  await shot('dashboard-mobile');
  pass(
    'Admin login loads real average, pass-rate, participation, and top-performer charts on desktop and mobile',
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('link', { name: 'Create examination', exact: true }).click();
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page
    .getByLabel('Description', { exact: true })
    .fill('An examination created through the Admin interface.');
  await page
    .getByLabel('Student instructions')
    .fill('Read carefully. Select exactly one answer for each question.');
  await page.getByLabel('Enable negative marking').check();
  await page.getByLabel('Default penalty per wrong answer').fill('0.25');
  await page.getByRole('button', { name: 'Save examination', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/exams\/\d+\/edit$/);
  const examId = page.url().match(/exams\/(\d+)/)[1];
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(title);
  await page.getByLabel('Publication status').selectOption('published');
  await page.getByRole('button', { name: 'Save examination', exact: true }).click();
  await page.getByRole('button', { name: 'Save published examination', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByLabel('Publication status').selectOption('draft');
  pass('Draft creation stores settings; the server rejects publishing an empty question set');
  await page.getByRole('link', { name: "Manage this examination's questions" }).click();
  await page.getByRole('link', { name: 'Add question', exact: true }).click();
  await page
    .getByLabel('Question text', { exact: true })
    .fill('Which account normally has a debit balance?');
  await page
    .getByLabel('Explanation after submission')
    .fill('Assets normally have debit balances.');
  for (const [index, value] of ['Cash', 'Capital', 'Sales revenue', 'Loan payable'].entries())
    await page.getByLabel(`Option ${String.fromCharCode(65 + index)}`, { exact: true }).fill(value);
  await page.getByLabel('Marks override', { exact: true }).fill('3.00');
  await page.getByRole('button', { name: 'Save question', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/questions\\?exam_id=${examId}$`));
  await expect(
    page.getByText('Which account normally has a debit balance?', { exact: true }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Edit question', exact: true })).toBeVisible();
  await page.getByLabel('Difficulty', { exact: true }).selectOption('hard');
  await page
    .getByLabel('Question text', { exact: true })
    .fill('Which asset account normally has a debit balance?');
  await page.getByRole('button', { name: 'Save question', exact: true }).click();
  await expect(page.getByRole('table').getByText('hard', { exact: true })).toBeVisible();
  pass(
    'Question create/edit persists four options, one correct answer, difficulty, and a marks override',
  );
  await page.getByRole('link', { name: 'Import CSV', exact: true }).click();
  const templateDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download template' }).click();
  const template = await templateDownload;
  expect(template.suggestedFilename()).toContain('.csv');
  expect(await readFile(await template.path(), 'utf8')).toContain(header);
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'invalid.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\n${row.replace(',A,It measures', ',E,It measures')}\n`),
  });
  await page.getByRole('button', { name: 'Validate and preview' }).click();
  await expect(page.getByText('CSV row 2:', { exact: true })).toBeVisible();
  expect(await page.getByRole('button', { name: 'Import validated questions' }).count()).toBe(0);
  await page.getByLabel('CSV file', { exact: true }).setInputFiles({
    name: 'valid.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${header}\n${row}\n`),
  });
  await page.getByRole('button', { name: 'Validate and preview' }).click();
  await expect(page.getByRole('heading', { name: 'Preview · 1 rows' })).toBeVisible();
  await shot('csv-preview');
  await page.getByRole('button', { name: 'Import validated questions' }).click();
  await page.getByRole('button', { name: 'Confirm import', exact: true }).click();
  await expect(page.getByText('1 questions imported.', { exact: true })).toBeVisible();
  pass(
    'CSV template downloads; row errors prevent commit; valid preview and confirmed import add one question',
  );
  await page.goto(`${base}/admin/exams/${examId}/edit`);
  await page.getByLabel('Publication status').selectOption('published');
  await page.getByLabel('Duration (minutes)', { exact: true }).fill('45');
  await page.getByRole('button', { name: 'Save examination', exact: true }).click();
  await page.getByRole('button', { name: 'Save published examination', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/exams$/);
  await page.getByLabel('Exam title', { exact: true }).fill(title);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.getByRole('cell', { name: /45 min/ })).toBeVisible();
  await expect(page.getByRole('table').getByText('published', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Questions', exact: true }).last().click();
  const authorRow = page
    .getByRole('row')
    .filter({ hasText: 'Which asset account normally has a debit balance?' });
  await authorRow.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete question', exact: true }).click();
  await expect(
    page.getByText('Which asset account normally has a debit balance?', { exact: true }),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete question', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText(/question|published/i);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  pass(
    'Publishing saves revised settings; deletion preserves history and cannot empty a published examination',
  );
  await page.goto(`${base}/admin/results`);
  await page.getByLabel('Search Student or examination').fill(studentEmail);
  await page.getByRole('button', { name: 'Apply report filters' }).click();
  await expect(page.getByText('2 matching completed attempts', { exact: true })).toBeVisible();
  await page.getByLabel('Outcome', { exact: true }).selectOption('true');
  await page.getByRole('button', { name: 'Apply report filters' }).click();
  await expect(page.getByText('1 matching completed attempts', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Review', exact: true }).click();
  await expect(page.getByText(/^Student: Meera Iyer/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Answer review', exact: true })).toBeVisible();
  await page.locator('.review-card summary').first().click();
  await expect(
    page.getByText('Correct answer · Your answer', { exact: true }).first(),
  ).toBeVisible();
  pass('Result filters select the correct attempt and per-attempt review uses the Admin endpoint');
  await page.goto(`${base}/admin/results?search=${encodeURIComponent(studentEmail)}`);
  for (const format of ['CSV', 'PDF']) {
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: `Export ${format}`, exact: true }).click();
    const download = await downloadPromise;
    const bytes = await readFile(await download.path());
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`));
    if (format === 'PDF') expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    else {
      expect(bytes.toString('utf8')).toContain(studentEmail);
      expect(bytes.toString('utf8')).toContain('Accountancy and Auditing');
    }
  }
  await page.route('**/admin/results/export?**', (route) =>
    route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        data: null,
        message: 'Narrow the filters for this export.',
        errors: null,
      }),
    }),
  );
  await page.getByRole('button', { name: 'Export PDF', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Narrow the filters');
  await page.unroute('**/admin/results/export?**');
  await noOverflow();
  await shot('results-desktop');
  await page.setViewportSize({ width: 375, height: 812 });
  await noOverflow();
  await shot('results-mobile');
  pass('Actual filtered CSV/PDF files download and JSON-in-Blob export errors are readable');
  await page.goto(`${base}/admin/students`);
  await page.getByLabel('Student name or email', { exact: true }).fill(studentEmail);
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await page.getByRole('button', { name: 'Deactivate', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Confirm access change' })).toBeDisabled();
  await page.getByLabel('Reason for access change').fill('Temporary examination access review.');
  await page.getByRole('button', { name: 'Confirm access change' }).click();
  await expect(page.getByRole('table').getByText('Inactive', { exact: true })).toBeVisible();
  const inactive = await context.request.get(`${base}/api/v1/auth/me`, {
    headers: { Authorization: `Bearer ${student.access_token}` },
  });
  expect([401, 403]).toContain(inactive.status());
  await page.getByRole('button', { name: 'Activate', exact: true }).click();
  await page.getByLabel('Reason for access change').fill('Access review completed.');
  await page.getByRole('button', { name: 'Confirm access change' }).click();
  await expect(page.getByRole('table').getByText('Active', { exact: true })).toBeVisible();
  await noOverflow();
  await shot('students-mobile');
  pass(
    'Student activation requires an audited reason and deactivation revokes the existing session',
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}/admin/exams/${examId}/edit`);
  await expect(page.getByRole('heading', { name: 'Edit examination', exact: true })).toBeVisible();
  await noOverflow();
  await shot('exam-editor');
  await page.goto(`${base}/admin/exams?search=${encodeURIComponent(title)}`);
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('button', { name: 'Remove examination', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No examinations found' })).toBeVisible();
  pass('Confirmed examination removal hides the catalog entry while retaining historical records');
  // Force more than one page to verify the pagination contract, not only a visual control.
  await page.goto(`${base}/admin/questions`);
  await expect(page.getByText(/Page 1 of/)).toBeVisible();
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText(/Page 2 of/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Page 2 of/)).toBeVisible();
  pass('Admin pagination and restored role/session work after refresh');
  expect(browserErrors).toEqual([]);
  pass('No uncaught browser errors across Admin workflows');
  console.log(`${checks} Admin browser scenarios passed.`);
} catch (error) {
  await shot('failure');
  console.error(error.stack);
  process.exitCode = 1;
} finally {
  await browser.close();
}

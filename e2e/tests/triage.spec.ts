import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

// US2 (quickstart V4, V5, SC-006). Development seed. Each run files 2 tickets per project, as the same
// requester as intake.spec (the FR-010 limit of 10 an hour allows about three full runs an hour).
const PASSWORD = 'isupport dev password';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  return page;
}

/** Files an "I'm not sure" ticket (so it goes to triage) and returns its reference. */
async function file(page: Page, subject: string, attach = false): Promise<string> {
  await page.goto('/tickets/new');
  await page.getByRole('radio', { name: /Technical Issue/ }).check();
  await page.getByRole('checkbox', { name: "I'm not sure which system" }).click();
  await page.getByLabel(/^Subject/).fill(subject);
  await page
    .getByLabel(/^Description/)
    .fill('Every page of the payroll portal shows error 500 today.');
  if (attach) {
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'proof.png', mimeType: 'image/png', buffer: PNG });
    await expect(page.getByText('Uploaded')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(page).toHaveURL(/submitted\/ISP-/);
  return (await page.getByTestId('reference-number').textContent())!;
}

/** Finds a ticket in the Triage list and opens one of its row actions. */
async function rowAction(page: Page, ref: string, action: string) {
  await page.goto(`/triage?q=${ref}`);
  await page
    .getByRole('button', { name: `Actions for ${ref}` })
    .first()
    .click();
  await page.getByRole('menuitem', { name: action }).click();
}

test('triage assigns one ticket and rejects another as its duplicate; scope is enforced', async ({
  browser,
}, info) => {
  test.setTimeout(90_000);
  const requesterEmail =
    info.project.name === 'chromium'
      ? 'requester.test@isupport.local'
      : 'station.requester.test@isupport.local';
  const n = Date.now().toString(36);
  const requester = await as(browser, requesterEmail);
  const original = await file(requester, `Payroll portal down ${n}`);
  const duplicate = await file(requester, `Payroll error again ${n}`, true);
  await requester.goto(`/tickets/${duplicate}`);
  const download = await requester.getByRole('link', { name: /proof\.png/ }).getAttribute('href');

  // Triage at NHQ: assign the original (W13).
  const triage = await as(browser, 'triage.test@isupport.local');
  await rowAction(triage, original, 'Assign…');
  const assign = triage.getByRole('dialog');
  await expect(assign.getByRole('heading', { name: `Assign ${original}` })).toBeVisible();
  await expect(assign.locator('#field-teamId option').nth(1)).toBeAttached();
  await assign.locator('#field-teamId').selectOption({ index: 1 });
  await assign.getByRole('radio', { name: /^High/ }).check();
  expect(await new AxeBuilder({ page: triage }).include('[role=dialog]').analyze()).toMatchObject({
    violations: [],
  });
  await assign.getByRole('button', { name: 'Assign ticket' }).click();
  await expect(assign).toBeHidden();
  await expect(triage.getByRole('button', { name: `Actions for ${original}` })).toHaveCount(0);

  // ... and reject the other as its duplicate (W14a).
  await rowAction(triage, duplicate, 'Reject…');
  const reject = triage.getByRole('dialog');
  await reject.getByRole('radio', { name: 'Duplicate of another ticket' }).check();
  await reject.getByLabel(/^Original ticket/).fill(original);
  await expect(reject.getByText(`✓ Payroll portal down ${n}`)).toBeVisible();
  await reject
    .getByLabel(/^Note to the requester/)
    .fill('We are fixing this under the first ticket.');
  await reject.getByRole('button', { name: 'Reject ticket' }).click();
  await expect(reject).toBeHidden();

  // The requester sees the reason, the note and the original (FR-024).
  await requester.goto(`/tickets/${duplicate}`);
  const panel = requester.getByRole('region', { name: 'This ticket was not accepted' });
  await expect(panel).toContainText('It duplicates another ticket.');
  await expect(panel).toContainText('We are fixing this under the first ticket.');
  await expect(panel.getByRole('link', { name: original })).toBeVisible();
  await expect(requester.getByText(/you can't reply/)).toBeVisible();

  // Another region's triage officer, and another requester, get not-found: page and download (SC-006).
  for (const email of [
    'triage.region2.test@isupport.local',
    'requester.region2.test@isupport.local',
  ]) {
    const outsider = await as(browser, email);
    await outsider.goto(`/tickets/${duplicate}`);
    await expect(outsider.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect((await outsider.request.get(download!)).status()).toBe(404);
    expect((await outsider.request.get(`/api/v1/tickets/${original}`)).status()).toBe(404);
  }
});

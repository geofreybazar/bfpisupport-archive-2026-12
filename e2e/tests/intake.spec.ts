import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Uses the development seed. Each project files as a different seeded requester, so the FR-010 hourly
// limit (10 per person) allows about ten full runs an hour.
const PASSWORD = 'isupport dev password';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const EICAR = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

async function seriousAxe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

const chooser = (page: Page) => page.locator('input[type=file]');

test.describe('submit a concern and track it (US1, quickstart V1–V3)', () => {
  test.beforeEach(async ({ page }, info) => {
    await signIn(
      page,
      info.project.name === 'chromium'
        ? 'requester.test@isupport.local'
        : 'station.requester.test@isupport.local',
    );
  });

  test('a requester submits with an attachment, then finds it in My tickets and in detail', async ({
    page,
  }) => {
    const subject = `FIIS save freezes ${Date.now().toString(36)}`;
    await page.goto('/tickets/new');
    await page.getByRole('radio', { name: /System Bug \/ Error/ }).check();
    await page.getByRole('combobox', { name: /Affected system/ }).fill('FII');
    await page.getByRole('option', { name: 'FIIS' }).click();
    await page.getByLabel(/^Subject/).fill(subject);
    await page
      .getByLabel(/^Description/)
      .fill('The incident form freezes every time I press Save, since this morning.');
    await chooser(page).setInputFiles({
      name: 'error-screen.png',
      mimeType: 'image/png',
      buffer: PNG,
    });
    await expect(page.getByText('Uploaded')).toBeVisible();
    await page.getByRole('button', { name: 'Submit ticket' }).click();

    await expect(page).toHaveURL(/\/tickets\/new\/submitted\/ISP-\d{4}-\d{6}$/);
    const ref = (await page.getByTestId('reference-number').textContent())!;
    await expect(page.getByText(/Your ticket goes to the .+\./)).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);

    await page.getByRole('link', { name: 'View ticket' }).click();
    await expect(page.getByRole('heading', { level: 1, name: subject })).toBeVisible();
    await expect(page.getByText(/^Support team: /)).toBeVisible();
    await expect(page.getByRole('link', { name: /error-screen\.png/ })).toBeVisible();
    await expect(page.getByText('Ticket submitted')).toBeVisible();

    await page.getByLabel('Your reply').fill('One more detail: it happens on every case.');
    await page.getByRole('button', { name: 'Send reply' }).click();
    await expect(page.getByText('One more detail: it happens on every case.')).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);

    await page.goto('/my-tickets');
    await page.getByRole('searchbox', { name: /Search/ }).fill(ref);
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page.getByRole('list', { name: 'My tickets' }).getByRole('listitem')).toHaveCount(
      1,
    );
    await expect(page.getByRole('link', { name: subject })).toBeVisible();
  });

  test('missing fields are listed in the error summary, and nothing is submitted', async ({
    page,
  }) => {
    await page.goto('/tickets/new');
    await page.getByLabel(/^Subject/).fill('Hi');
    await page.getByRole('button', { name: 'Submit ticket' }).click();
    const summary = page.getByRole('alert').filter({ hasText: /There are \d problems/ });
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('Choose the type of concern.');
    await expect(summary).toContainText('Choose the affected system');
    await expect(summary).toContainText('Enter at least 5 characters for the subject.');
    await expect(summary).toContainText('Enter at least 10 characters for the description.');
    await summary.getByRole('link', { name: /subject/ }).click();
    await expect(page.getByLabel(/^Subject/)).toBeFocused();
    await expect(page).toHaveURL(/\/tickets\/new$/);
  });

  test('a file carrying malware (EICAR) is refused', async ({ page }) => {
    await page.goto('/tickets/new');
    await chooser(page).setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: EICAR });
    await expect(page.getByText('This file was blocked because it may be harmful.')).toBeVisible();
    await expect(page.getByText('Uploaded')).toHaveCount(0);
  });

  test('@a11y New ticket and My tickets have no serious or critical axe violations', async ({
    page,
  }) => {
    await page.goto('/tickets/new');
    await expect(page.getByRole('radio').first()).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await page.goto('/my-tickets');
    await expect(page.getByRole('heading', { level: 1, name: 'My tickets' })).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
  });
});

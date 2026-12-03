import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

// US7 (quickstart V13): an auditor searches the audit log; others cannot reach it.
const PASSWORD = 'isupport dev password';

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  return page;
}

test('an auditor filters the audit log and reads an entry; an agent cannot open it', async ({
  browser,
}) => {
  const auditor = await as(browser, 'auditor.test@isupport.local');
  await auditor.goto('/admin/audit');
  await expect(auditor.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();

  await auditor.getByLabel('Action').selectOption({ label: 'Signed in' });
  await auditor.getByRole('button', { name: 'Apply' }).click();
  await expect(auditor).toHaveURL(/action=AUTH_LOGIN_SUCCESS/);
  const entry = auditor.getByRole('button', { name: /^Details: Signed in/ }).first();
  const card = auditor.getByRole('list', { name: 'Audit entries' }).getByRole('button').first();
  await ((await entry.isVisible()) ? entry : card).click();
  const drawer = auditor.getByRole('dialog');
  await expect(drawer.getByRole('heading', { name: 'Signed in' })).toBeVisible();
  await expect(drawer).toContainText('Request ID');
  await expect(drawer.getByRole('button', { name: /delete|edit/i })).toHaveCount(0);
  const axe = await new AxeBuilder({ page: auditor })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
  await auditor.keyboard.press('Escape');

  // A range over 366 days is refused in the form.
  await auditor.getByLabel(/^From/).fill('2024-01-01');
  await auditor.getByRole('button', { name: 'Apply' }).click();
  await expect(auditor.getByRole('alert').filter({ hasText: 'There is a problem' })).toContainText(
    'Choose a range of up to 366 days.',
  );

  const agent = await as(browser, 'agent.test@isupport.local');
  await agent.goto('/admin/audit');
  await expect(agent.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
});

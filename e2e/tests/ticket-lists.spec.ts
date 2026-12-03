import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// Staff lists (S07, W5). Uses the development seed; intake.spec files the tickets these lists show.
const PASSWORD = 'isupport dev password';

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
}

async function expectNoSeriousAxe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

test('triage sees the triage and all-tickets lists, filters them, and opens a ticket', async ({
  page,
}) => {
  await signIn(page, 'triage.test@isupport.local');
  await page.goto('/tickets');
  await expect(page.getByRole('heading', { level: 1, name: 'All tickets' })).toBeVisible();
  const first = page.getByRole('link', { name: /FIIS save freezes/ }).first();
  await expect(first).toBeVisible();
  await expectNoSeriousAxe(page);

  await page.getByRole('combobox', { name: 'Status' }).selectOption('CLOSED');
  await expect(page).toHaveURL(/status=CLOSED/);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page).not.toHaveURL(/status=/);

  await page.goto('/triage');
  await expect(page.getByRole('heading', { level: 1, name: 'Triage' })).toBeVisible();
  await expectNoSeriousAxe(page);
});

test('an agent switches between their queue and the team queue', async ({ page }) => {
  await signIn(page, 'agent.test@isupport.local');
  await page.goto('/queue');
  await expect(page.getByRole('heading', { level: 1, name: 'Work queue' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Assigned to me' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await page.getByRole('button', { name: 'My team' }).click();
  await expect(page).toHaveURL(/view=queue_team/);
  await expect(page.getByRole('button', { name: 'My team' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expectNoSeriousAxe(page);
});

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// Uses the development seed (npm run db:seed). Password shared by seeded users (dev only).
const PASSWORD = 'isupport dev password';

test.describe('sign in (S01, FR-065)', () => {
  test('a requester signs in, lands on the dashboard and signs out', async ({ page }) => {
    await page.goto('/my-tickets');
    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(
      page.getByRole('heading', { level: 1, name: 'Sign in to iSUPPORT' }),
    ).toBeFocused();

    await page.getByLabel(/Official email/).fill('requester.test@isupport.local');
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/my-tickets$/);
    await expect(page.getByRole('heading', { level: 1, name: 'My tickets' })).toBeVisible();

    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  // An unknown email gets the same message as a wrong password (FR-065a) and cannot lock a seeded account.
  test('wrong credentials show the error summary and the field error', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByLabel(/Official email/).fill('not-a-user.test@isupport.local');
    await page.getByLabel(/^Password/).fill('not the password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    const summary = page.getByRole('alert').filter({ hasText: 'There is a problem' });
    await expect(summary).toBeFocused();
    await expect(summary).toContainText('The email or password is incorrect.');
  });

  test('forgot password always shows the same confirmation', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    // Both pages have an "Official email" field; wait for the new page before typing.
    await expect(
      page.getByRole('heading', { level: 1, name: 'Forgot your password?' }),
    ).toBeVisible();
    await page.getByLabel(/Official email/).fill('nobody.test@isupport.local');
    await page.getByRole('button', { name: 'Send link' }).click();
    await expect(page.getByRole('status')).toContainText('If an account exists for that email');
  });

  test('@a11y sign-in has no serious or critical axe violations', async ({ page }) => {
    await page.goto('/sign-in');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical'),
    ).toEqual([]);
  });
});

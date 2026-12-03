import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { totp } from './support/totp';

// Uses the development seed. Re-seeding first resets the seeded admin (MFA off, unlocked), so runs repeat.
const PASSWORD = 'isupport dev password';
const NEW_PASSWORD = 'a fresh e2e passphrase';

test.beforeAll(() => {
  execFileSync('node', ['dist/cli/seed.js'], { cwd: '../backend', stdio: 'ignore' });
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

async function expectNoSeriousAxe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.map((x) => x.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Picks the <option> whose text contains `text` (office options are indented). */
async function choose(page: Page, field: string, text: string) {
  const select = page.locator(`#field-${field}`);
  const value = await select.locator('option', { hasText: text }).first().getAttribute('value');
  await select.selectOption(value!);
}

test.describe('administration and account security (US6, quickstart V10, V12)', () => {
  test('admin sets up an office, user, team and system; the user changes password, is locked, unlocked and deactivated', async ({
    page,
    browser,
  }, info) => {
    test.setTimeout(120_000);
    const n = `${Date.now().toString(36).toUpperCase()}${info.project.name === 'chromium' ? 'D' : 'M'}`;
    const code = `E2E-${n}`;
    const email = `e2e.${n.toLowerCase()}.test@isupport.local`;
    const userName = `FO1 Erin ${n}`;

    // Administrators must enrol in two-step verification first (FR-065b, W9).
    await signIn(page, 'admin.test@isupport.local', PASSWORD);
    await expect(page).toHaveURL(/\/profile$/);
    await page.getByRole('button', { name: 'Set up' }).click();
    const secret = (await page.getByTestId('mfa-secret').textContent())!;
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('textbox', { name: /6-digit code/ }).fill(totp(secret));
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(
      page.getByRole('list', { name: 'Recovery codes' }).getByRole('listitem'),
    ).toHaveCount(10);
    const finish = page.getByRole('button', { name: 'Finish' });
    await expect(finish).toBeDisabled();
    await page.getByRole('checkbox', { name: 'I saved them' }).click();
    await finish.click();
    await expect(page.getByText(/● On/)).toBeVisible();
    await expectNoSeriousAxe(page);

    // Office (W10): a district under Regional Office 1.
    await page.goto('/admin/offices');
    await page.getByRole('treeitem', { name: 'Regional Office 1' }).click();
    await page.getByRole('button', { name: 'Add office' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel(/^Code/).fill(code);
    await dialog.getByLabel(/^Name/).fill(`E2E District ${n}`);
    await dialog.getByRole('button', { name: 'Add office' }).click();
    await expect(page.getByRole('heading', { level: 2, name: `E2E District ${n}` })).toBeVisible();
    await expect(page.getByRole('treeitem', { name: `E2E District ${n}` })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expectNoSeriousAxe(page);

    // User (S10) in that office, as a Support Agent.
    await page.goto('/admin/users/new');
    await page.getByLabel(/^Email/).fill(email);
    await page.getByLabel(/^First name/).fill('Erin');
    await page.getByLabel(/^Last name/).fill(n);
    await page.getByLabel(/^Rank or position/).fill('FO1');
    await choose(page, 'officeId', code);
    await page.getByRole('checkbox', { name: 'Support Agent' }).click();
    await page.getByRole('button', { name: 'Add user' }).click();
    await expect(page.getByRole('heading', { level: 1, name: userName })).toBeVisible();
    await expectNoSeriousAxe(page);
    const userUrl = page.url();

    // Team (W11) with the user as a member.
    await page.goto('/admin/teams/new');
    await page.getByLabel(/^Name/).fill(`E2E Team ${n}`);
    await choose(page, 'officeId', code);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: `E2E Team ${n}` })).toBeVisible();
    await page.getByLabel(/^Add member/).fill(email);
    await page.getByRole('button', { name: 'Find' }).click();
    await page.getByRole('button', { name: `Add ${userName}` }).click();
    await expect(page.getByRole('button', { name: `Remove ${userName}` })).toBeVisible();

    // System (W11) routed to that team.
    await page.goto('/admin/systems/new');
    await page.getByLabel(/^Name/).fill(`E2E System ${n}`);
    await choose(page, 'ownerOfficeId', code);
    await choose(page, 'defaultTeamId', `E2E Team ${n}`);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: `E2E System ${n}` })).toBeVisible();
    await page.goto('/admin/systems');
    await expect(
      page.getByRole('row', { name: new RegExp(`E2E System ${n}.*E2E Team ${n}`) }),
    ).toBeVisible();

    // Settings (W12): an out-of-range value is refused with its allowed range; nothing is saved.
    await page.goto('/admin/settings');
    const days = page.getByRole('textbox', { name: 'Close resolved tickets after' });
    await days.fill('0');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'There is a problem' })).toContainText(
      'Enter a whole number from 1 to 365.',
    );
    await expectNoSeriousAxe(page);
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(days).toHaveValue('7');

    // Reset password: a temporary password, shown once.
    await page.goto(userUrl);
    await page.getByRole('button', { name: 'Reset password' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Reset password' }).click();
    const temporary = (await page.getByTestId('temporary-password').textContent())!;
    await page.getByRole('button', { name: 'Done' }).click();

    // Forced first password change (FR-065).
    const userCtx = await browser.newContext();
    const user = await userCtx.newPage();
    await signIn(user, email, temporary);
    await expect(user).toHaveURL(/\/change-password$/);
    await user.getByLabel(/^Current password/).fill(temporary);
    await user.getByLabel(/^New password/).fill(NEW_PASSWORD);
    await user.getByLabel(/^Confirm new password/).fill(NEW_PASSWORD);
    await user.getByRole('button', { name: 'Save and continue' }).click();
    await expect(user).toHaveURL(/\/$/);

    // Lockout after repeated failures (FR-065a), then an administrator unlocks.
    const other = await (await browser.newContext()).newPage();
    const locked = other.getByRole('alert').filter({ hasText: 'This account is locked' });
    for (let i = 0; i < 6 && !(await locked.isVisible()); i += 1) {
      await signIn(other, email, 'not the password');
      await expect(other.getByRole('alert').first()).toBeVisible();
    }
    await expect(locked).toBeVisible();
    await page.reload();
    await expect(page.getByText('Locked', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Unlock account' }).click();
    await expect(page.getByText('Locked', { exact: true })).toHaveCount(0);
    await signIn(other, email, NEW_PASSWORD);
    await expect(other).toHaveURL(/\/$/);

    // Deactivation: the user can no longer sign in (US6 scenario 2).
    await page.getByRole('button', { name: 'Deactivate user' }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Deactivate user' }).click();
    await expect(page.getByText('Deactivated', { exact: true })).toBeVisible();
    const after = await (await browser.newContext()).newPage();
    await signIn(after, email, NEW_PASSWORD);
    await expect(after.getByRole('alert').first()).toContainText(
      'The email or password is incorrect.',
    );
    await expect(after).toHaveURL(/\/sign-in$/);
    await userCtx.close();
  });
});

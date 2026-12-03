import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { totp } from './support/totp';

// T139 (FR-080, FR-081, SC-007): axe on every P1 page, run by both projects (desktop and 390 px),
// plus keyboard-only walkthroughs of the four key flows. Development seed accounts.
const PASSWORD = 'isupport dev password';

async function as(browser: Browser, email?: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  if (!email) return page;
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  // Administrators must enrol in two-step verification before any other page opens (FR-065b).
  if (await page.getByRole('button', { name: 'Set up' }).isVisible()) {
    await page.getByRole('button', { name: 'Set up' }).click();
    const secret = (await page.getByTestId('mfa-secret').textContent())!;
    await page.getByRole('button', { name: 'Next' }).click();
    await page.getByRole('textbox', { name: /6-digit code/ }).fill(totp(secret));
    await page.getByRole('button', { name: 'Verify' }).click();
    await page.getByRole('checkbox', { name: 'I saved them' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
    await expect(page.getByText(/● On/)).toBeVisible();
  }
  return page;
}

/** Every axe violation (any impact) against WCAG 2.2 A/AA, as readable strings. */
async function violations(page: Page): Promise<string[]> {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Let lists and forms finish loading before scanning.
  await expect(page.getByText(/^Loading/)).toHaveCount(0);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return results.violations
    .map((v) => ({
      ...v,
      // False positive: an expanded treeitem's "visible text" includes its child group, but the
      // APG tree pattern names each item by its own label only (the office name).
      nodes:
        v.id === 'label-content-name-mismatch'
          ? v.nodes.filter((n) => !n.html.startsWith('<li role="treeitem"'))
          : v.nodes,
    }))
    .filter((v) => v.nodes.length)
    .map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Opens the first link in the main area whose href matches, from the list at `listUrl`. */
async function firstDetail(page: Page, listUrl: string, href: RegExp) {
  await page.goto(listUrl);
  const links = page.getByRole('main').locator('a');
  let target: string | undefined;
  // The list loads after the page header, so wait for a matching row link.
  await expect
    .poll(
      async () => {
        const hrefs = await links.evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''));
        return (target = hrefs.find((h) => href.test(h)));
      },
      { message: `a link matching ${href} on ${listUrl}` },
    )
    .toBeTruthy();
  await page.goto(target!);
}

let ref = '';

test.beforeAll(async ({ browser }) => {
  // Re-seed so the admin starts un-enrolled in each project's run.
  execFileSync('node', ['dist/cli/seed.js', '--e2e'], { cwd: '../backend', stdio: 'ignore' });
  // One ticket to scan detail and submitted pages with.
  const page = await as(browser, 'requester.test@isupport.local');
  await page.goto('/tickets/new');
  await page.getByRole('radio', { name: /System Bug \/ Error/ }).check();
  await page.getByRole('combobox', { name: /Affected system/ }).fill('FII');
  await page.getByRole('option', { name: 'FIIS' }).click();
  await page.getByLabel(/^Subject/).fill(`Accessibility scan ${Date.now().toString(36)}`);
  await page.getByLabel(/^Description/).fill('A ticket the accessibility sweep scans.');
  await page.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(page).toHaveURL(/submitted\/ISP-/);
  ref = (await page.getByTestId('reference-number').textContent())!;
  await page.context().close();
});

const PAGES: { who?: string; paths: (string | [string, RegExp])[] }[] = [
  { paths: ['/sign-in', '/forgot-password', '/reset-password/not-a-real-token'] },
  {
    who: 'requester.test@isupport.local',
    paths: [
      '/',
      '/tickets/new',
      '/tickets/new/submitted/:ref',
      '/my-tickets',
      '/tickets/:ref',
      '/notifications',
      '/profile',
      '/change-password',
      '/no-such-page',
    ],
  },
  { who: 'agent.test@isupport.local', paths: ['/', '/queue', '/tickets/:ref'] },
  { who: 'triage.test@isupport.local', paths: ['/', '/triage'] },
  { who: 'lead.test@isupport.local', paths: ['/', '/tickets'] },
  { who: 'management.test@isupport.local', paths: ['/'] },
  {
    who: 'admin.test@isupport.local',
    paths: [
      '/admin/users',
      ['/admin/users', /^\/admin\/users\/(?!new$|import$)[^/]+$/],
      '/admin/users/new',
      '/admin/users/import',
      '/admin/offices',
      '/admin/teams',
      ['/admin/teams', /^\/admin\/teams\/(?!new$|import$)[^/]+$/],
      '/admin/systems',
      ['/admin/systems', /^\/admin\/systems\/(?!new$|import$)[^/]+$/],
      '/admin/categories',
      ['/admin/categories', /^\/admin\/categories\/(?!new$|import$)[^/]+$/],
      '/admin/settings',
    ],
  },
  { who: 'auditor.test@isupport.local', paths: ['/admin/audit'] },
];

for (const { who, paths } of PAGES) {
  test(`@a11y ${who ?? 'guest'}: every page has no axe violations`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await as(browser, who);
    const found: Record<string, string[]> = {};
    for (const p of paths) {
      const name = Array.isArray(p) ? `${p[0]} → detail` : p;
      if (Array.isArray(p)) await firstDetail(page, p[0], p[1]);
      else await page.goto(p.replace(':ref', ref));
      const v = await violations(page);
      if (v.length) found[name] = v;
    }
    expect(found).toEqual({});
  });
}

/** Presses Tab until `target` has focus, then checks the focus ring shows (WCAG 2.1.1, 2.4.7). */
async function tabTo(page: Page, target: ReturnType<Page['locator']>, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      expect(await target.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`Tab never reached ${target.toString()}`);
}

test.describe('@a11y keyboard-only walkthroughs of the key flows', () => {
  test('sign-in', async ({ browser }) => {
    const page = await as(browser);
    await page.goto('/sign-in');
    await tabTo(page, page.getByLabel(/Official email/));
    await page.keyboard.type('requester.test@isupport.local');
    await tabTo(page, page.getByLabel(/^Password/));
    await page.keyboard.type(PASSWORD);
    await page.keyboard.press('Enter');
    await expect(page).not.toHaveURL(/sign-in/);
  });

  test('new ticket', async ({ browser }) => {
    const page = await as(browser, 'requester.test@isupport.local');
    await page.goto('/tickets/new');
    const bug = page.getByRole('radio', { name: /System Bug \/ Error/ });
    await tabTo(page, page.getByRole('radio').first());
    // Arrow keys move through a radio group; stop on System Bug / Error.
    for (let i = 0; i < 10 && !(await bug.isChecked()); i++) await page.keyboard.press('ArrowDown');
    await expect(bug).toBeChecked();
    await tabTo(page, page.getByRole('combobox', { name: /Affected system/ }));
    await page.keyboard.type('FIIS');
    await expect(page.getByRole('option', { name: 'FIIS' })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.getByRole('combobox', { name: /Affected system/ })).toHaveValue('FIIS');
    await tabTo(page, page.getByLabel(/^Subject/));
    await page.keyboard.type('Keyboard-only submission');
    await tabTo(page, page.getByLabel(/^Description/));
    await page.keyboard.type('Submitted without a mouse, to check keyboard access.');
    await tabTo(page, page.getByRole('button', { name: 'Submit ticket' }));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/submitted\/ISP-/);
  });

  test('ticket detail', async ({ browser }) => {
    const page = await as(browser, 'requester.test@isupport.local');
    await page.goto(`/tickets/${ref}`);
    await tabTo(page, page.getByLabel('Your reply'));
    await page.keyboard.type('Replying with the keyboard only.');
    await tabTo(page, page.getByRole('button', { name: 'Send reply' }));
    await page.keyboard.press('Enter');
    await expect(page.getByText('Replying with the keyboard only.')).toBeVisible();
  });

  test('work queue', async ({ browser }) => {
    const page = await as(browser, 'triage.test@isupport.local');
    await page.goto('/triage');
    // The first ticket in the queue (triage holds tickets with no route, not the FIIS one above).
    const row = page.getByRole('main').locator('a[href^="/tickets/ISP-"]:visible').first();
    await expect(row).toBeVisible();
    await tabTo(page, row, 200);
    const href = (await row.getAttribute('href'))!;
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await tabTo(page, page.getByRole('button', { name: 'Assign', exact: true }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Assign', exact: true })).toBeFocused();
  });
});

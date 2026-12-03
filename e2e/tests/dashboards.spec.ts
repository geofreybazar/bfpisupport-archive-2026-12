import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

// US8 (quickstart V14, FR-050): each role's dashboard; every number opens a list with that total.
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

/** The total of the list on screen: the pager's "of N", the rows of a one-page list, or 0. */
async function listTotal(page: Page): Promise<number> {
  const main = page.getByRole('main');
  // Wait for a settled list: a pager, an empty state, or the one-page My tickets list.
  await expect(
    main
      .getByText(/\d+–\d+ of \d+/)
      .or(main.getByText(/^(No tickets|Nothing in this queue)/))
      .or(main.getByRole('list', { name: 'My tickets' }))
      .first(),
  ).toBeVisible();
  const text = await main.innerText();
  const pager = text.match(/\d+–\d+ of (\d+)/);
  if (pager) return Number(pager[1]);
  const mine = main.getByRole('list', { name: 'My tickets' });
  if (await mine.count()) return mine.getByRole('listitem').count();
  return 0;
}

/** Clicks every number on the dashboard at `url` and checks the list it opens has that total. */
async function everyFigureMatches(page: Page, url: string) {
  await page.goto(url);
  const figures = page.getByTestId('dashboard-figure');
  await expect(figures.first()).toBeVisible();
  const n = await figures.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    await page.goto(url);
    const figure = page.getByTestId('dashboard-figure').nth(i);
    const label = (await figure.locator('span').first().textContent())!;
    const count = Number((await figure.locator('span').nth(1).textContent())!.replace(/,/g, ''));
    await figure.click();
    await expect(page).not.toHaveURL(url);
    expect({ label, total: await listTotal(page) }).toEqual({ label, total: count });
  }
  await page.goto(url);
  await expect(page.getByTestId('dashboard-figure').first()).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
}

test('@a11y every dashboard number opens a list with the same total, for each role', async ({
  browser,
}) => {
  test.setTimeout(180_000);
  // A fresh ticket, so intake and requester counts are not all zero on an empty database.
  const requester = await as(browser, 'requester.test@isupport.local');
  await requester.goto('/tickets/new');
  await requester.getByRole('radio', { name: /Technical Issue/ }).check();
  await requester.getByRole('checkbox', { name: "I'm not sure which system" }).click();
  await requester.getByLabel(/^Subject/).fill(`Dashboard check ${Date.now().toString(36)}`);
  await requester
    .getByLabel(/^Description/)
    .fill('The payroll portal shows error 500 when I open my payslip.');
  await requester.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(requester).toHaveURL(/submitted\/ISP-/);

  // A requester-only user has no tabs; the dashboard is theirs.
  await requester.goto('/');
  await expect(requester.getByRole('tablist')).toHaveCount(0);
  await everyFigureMatches(requester, '/');

  for (const [email, view, tab] of [
    ['agent.test@isupport.local', 'agent', 'My work'],
    ['lead.test@isupport.local', 'lead', 'My team'],
    ['triage.test@isupport.local', 'triage', 'Triage'],
    ['management.test@isupport.local', 'overview', 'Overview'],
  ] as const) {
    const page = await as(browser, email);
    await page.goto('/');
    // Staff see their role's tab plus My tickets.
    await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'My tickets' })).toBeVisible();
    await everyFigureMatches(page, `/?view=${view}`);
  }
});

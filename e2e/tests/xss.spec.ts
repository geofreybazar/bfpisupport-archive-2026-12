import { expect, test, type Browser, type Page } from '@playwright/test';

// T141 (NFR-002): stored markup in a subject, description or message renders as text, everywhere.
const PASSWORD = 'isupport dev password';
const PROBE = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  // Any script the probe manages to run sets the flag or opens a dialog: both fail the test.
  page.on('dialog', (d) => {
    throw new Error(`Unexpected dialog: ${d.message()}`);
  });
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  return page;
}

async function expectInert(page: Page) {
  await expect(page.getByText(PROBE).filter({ visible: true }).first()).toBeVisible();
  // Give an onerror handler time to fire before checking.
  await page.waitForLoadState('networkidle');
  expect(await page.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
  expect(await page.locator('main img[src="x"], main script:not([src])').count()).toBe(0);
}

test('stored markup shows as text to the requester and to staff', async ({ browser }) => {
  test.setTimeout(90_000);
  const requester = await as(browser, 'requester.test@isupport.local');
  const doc = await requester.goto('/tickets/new');
  // The SPA document itself carries the CSP that blocks inline script (defence in depth).
  expect(doc!.headers()['content-security-policy']).toContain("script-src 'self'");

  await requester.getByRole('radio', { name: /System Bug \/ Error/ }).check();
  await requester.getByRole('combobox', { name: /Affected system/ }).fill('FII');
  await requester.getByRole('option', { name: 'FIIS' }).click();
  await requester.getByLabel(/^Subject/).fill(PROBE);
  await requester.getByLabel(/^Description/).fill(PROBE);
  await requester.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(requester).toHaveURL(/submitted\/ISP-/);
  const ref = (await requester.getByTestId('reference-number').textContent())!;

  await requester.goto(`/tickets/${ref}`);
  await requester.getByLabel('Your reply').fill(PROBE);
  await requester.getByRole('button', { name: 'Send reply' }).click();
  await expect(requester.getByText(PROBE)).toHaveCount(3); // subject, description, reply
  await expectInert(requester);

  await requester.goto('/my-tickets');
  await expectInert(requester);

  const lead = await as(browser, 'lead.test@isupport.local');
  await lead.goto(`/tickets?q=${ref}`);
  await expectInert(lead);
  await lead.goto(`/tickets/${ref}`);
  await expectInert(lead);
});

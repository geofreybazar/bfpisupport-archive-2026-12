import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';

// US4 (quickstart V7). Development seed: FIIS routes to the ICT Systems Team (agent.test, lead.test).
// Setup goes through the API so the test spends its time on what US4 adds: confirm, reopen, auto-close.
const PASSWORD = 'isupport dev password';
const ORIGIN = 'http://localhost:3000';

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  return page;
}

/** A state-changing API call as the page's user: session cookie, CSRF token and Origin, like the SPA. */
async function api<T = Record<string, unknown>>(
  page: Page,
  path: string,
  body: object,
): Promise<T> {
  await page.request.get('/api/v1/auth/csrf');
  const csrf = (await page.context().cookies()).find((c) => c.name === 'csrf_token')!.value;
  const res = await page.request.post(`/api/v1${path}`, {
    data: body,
    headers: { 'X-CSRF-Token': csrf, Origin: ORIGIN },
  });
  expect(res.ok(), `${path}: ${res.status()} ${await res.text()}`).toBe(true);
  return (await res.json()) as T;
}

async function resolvedTickets(
  browser: Browser,
  count: number,
): Promise<{ requester: Page; refs: string[] }> {
  const requester = await as(browser, 'requester.region2.test@isupport.local');
  const lead = await as(browser, 'lead.test@isupport.local');
  const agent = await as(browser, 'agent.test@isupport.local');
  const categories = (await (await requester.request.get('/api/v1/catalog/categories')).json()) as {
    id: number;
  }[];
  const systems = (await (await requester.request.get('/api/v1/catalog/systems')).json()) as {
    id: number;
    name: string;
  }[];
  const fiis = systems.find((s) => s.name === 'FIIS')!;
  const refs: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const { referenceNumber: ref } = await api<{ referenceNumber: string }>(requester, '/tickets', {
      categoryId: categories[0]!.id,
      systemId: fiis.id,
      subject: `Report export fails ${Date.now().toString(36)}-${i}`,
      description: 'Exporting the monthly incident report to PDF fails every time.',
      attachmentIds: [],
    });
    const teams = (await (await lead.request.get(`/api/v1/tickets/${ref}/assignable`)).json()) as {
      id: number;
      isDefault: boolean;
      members: { id: string; isLead: boolean }[];
    }[];
    const team = teams.find((t) => t.isDefault)!;
    const agentId = team.members.find((m) => !m.isLead)!.id;
    await api(lead, `/tickets/${ref}/actions/assign`, {
      expectedVersion: 1,
      teamId: team.id,
      assigneeId: agentId,
      priority: 'MEDIUM',
    });
    await api(agent, `/tickets/${ref}/actions/start`, { expectedVersion: 2 });
    await api(agent, `/tickets/${ref}/actions/resolve`, {
      expectedVersion: 3,
      resolutionSummary: 'Fixed the PDF template; exports work again.',
    });
    refs.push(ref);
  }
  return { requester, refs };
}

test('a requester confirms one ticket, reopens another, and a third closes on its own', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const { requester, refs } = await resolvedTickets(browser, 3);
  const [toConfirm, toReopen, toAutoClose] = refs as [string, string, string];

  // Confirm (US4 scenario 1): closed and read-only, with a way to follow up.
  await requester.goto(`/tickets/${toConfirm}`);
  const banner = requester.getByRole('region', { name: 'Support marked this resolved' });
  await expect(banner).toContainText('Fixed the PDF template');
  await banner.getByRole('button', { name: 'Confirm fixed' }).click();
  await expect(requester.getByText(/This ticket is closed, so you can't reply/)).toBeVisible();
  await expect(requester.getByRole('textbox', { name: 'Your reply' })).toHaveCount(0);
  await requester.getByRole('link', { name: 'Create related ticket' }).click();
  await expect(requester.getByRole('note')).toContainText(toConfirm);

  // Reopen within the window (US4 scenario 2).
  await requester.goto(`/tickets/${toReopen}`);
  await requester.getByRole('button', { name: 'Still a problem' }).click();
  const dialog = requester.getByRole('dialog');
  await dialog.getByLabel(/What is still wrong/).fill('Exports fail again for March.');
  await dialog.getByRole('button', { name: 'Reopen ticket' }).click();
  await expect(dialog).toBeHidden();
  await expect(requester.getByText('Being worked on').first()).toBeVisible();
  await expect(requester.getByText('Ticket reopened')).toBeVisible();

  // Auto-close after 7 days (US4 scenario 3), run as an operator would (quickstart V7).
  execFileSync('node', ['dist/cli/run-job.js', 'auto-close', '--now=+8d'], {
    cwd: '../backend',
    stdio: 'pipe',
  });
  await requester.goto(`/tickets/${toAutoClose}`);
  await expect(requester.getByText('Closed automatically')).toBeVisible();
  await expect(requester.getByText(/This ticket is closed/)).toBeVisible();
  // The reopened ticket is In Progress again, so the job left it alone.
  await requester.goto(`/tickets/${toReopen}`);
  await expect(requester.getByText('Being worked on').first()).toBeVisible();
});

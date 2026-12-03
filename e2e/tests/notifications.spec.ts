import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

// US5 (quickstart V9). Needs `mailpit` on PATH (installed in ~/.local/bin). The test owns Mailpit so it
// can stop and restart it; it runs the email outbox through the real CLI, as an operator would.
const PASSWORD = 'isupport dev password';
const ORIGIN = 'http://localhost:3000';
const MAILPIT = 'http://127.0.0.1:8025';

let mailpit: ChildProcess | undefined;

async function startMailpit() {
  mailpit = spawn('mailpit', ['--smtp', '127.0.0.1:1025', '--listen', '127.0.0.1:8025'], {
    stdio: 'ignore',
  });
  for (let i = 0; i < 50; i += 1) {
    if ((await fetch(`${MAILPIT}/livez`).catch(() => null))?.ok) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Mailpit did not start (is another one using ports 1025/8025?)');
}
async function stopMailpit() {
  const p = mailpit;
  mailpit = undefined;
  if (!p) return;
  await new Promise<void>((resolve) => {
    p.once('exit', () => resolve());
    p.kill();
  });
}
const runOutbox = (now = '+0m') =>
  execFileSync('node', ['dist/cli/run-job.js', 'email-outbox', `--now=${now}`], {
    cwd: '../backend',
    stdio: 'pipe',
  });
const inbox = async (): Promise<{ Subject: string; To: { Address: string }[] }[]> =>
  ((await (await fetch(`${MAILPIT}/api/v1/messages?limit=500`)).json()) as { messages: [] })
    .messages;

test.beforeAll(startMailpit);
test.afterAll(stopMailpit);

async function as(browser: Browser, email: string): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/sign-in');
  await page.getByLabel(/Official email/).fill(email);
  await page.getByLabel(/^Password/).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).not.toHaveURL(/sign-in/);
  return page;
}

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

test('a reply reaches the requester in-app and by email once, even across a mail outage', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const requester = await as(browser, 'requester.region2.test@isupport.local');
  const lead = await as(browser, 'lead.test@isupport.local');
  const agent = await as(browser, 'agent.test@isupport.local');

  const systems = (await (await requester.request.get('/api/v1/catalog/systems')).json()) as {
    id: number;
    name: string;
  }[];
  const categories = (await (await requester.request.get('/api/v1/catalog/categories')).json()) as {
    id: number;
  }[];
  const { referenceNumber: ref } = await api<{ referenceNumber: string }>(requester, '/tickets', {
    categoryId: categories[0]!.id,
    systemId: systems.find((s) => s.name === 'FIIS')!.id,
    subject: `Secret subject ${Date.now().toString(36)}`,
    description: 'The incident list will not load past page 3.',
    attachmentIds: [],
  });
  const teams = (await (await lead.request.get(`/api/v1/tickets/${ref}/assignable`)).json()) as {
    id: number;
    isDefault: boolean;
    members: { id: string; isLead: boolean }[];
  }[];
  const team = teams.find((t) => t.isDefault)!;
  await api(lead, `/tickets/${ref}/actions/assign`, {
    expectedVersion: 1,
    teamId: team.id,
    assigneeId: team.members.find((m) => !m.isLead)!.id,
    priority: 'MEDIUM',
  });

  // The receipt arrives by email (quickstart V1), without the subject (FR-042).
  runOutbox();
  const receipt = (await inbox()).find((m) => m.Subject === `[iSUPPORT] ${ref}: Ticket received`);
  expect(receipt?.To[0]?.Address).toBe('requester.region2.test@isupport.local');
  expect(JSON.stringify(await inbox())).not.toContain('Secret subject');

  // Mail goes down. The agent writes an internal note and a public reply; both still succeed.
  await stopMailpit();
  await requester.goto('/my-tickets');
  const bell = requester.getByRole('button', { name: /^Notifications/ });
  const unread = async () =>
    (
      (await (await requester.request.get('/api/v1/notifications/unread-count')).json()) as {
        count: number;
      }
    ).count;
  const label = (n: number) => (n ? `Notifications, ${n} unread` : 'Notifications');
  const before = await unread();
  await api(agent, `/tickets/${ref}/messages`, {
    kind: 'INTERNAL_NOTE',
    body: 'Pagination bug in the incident API.',
    attachmentIds: [],
  });
  await api(agent, `/tickets/${ref}/messages`, {
    kind: 'PUBLIC_REPLY',
    body: 'We are fixing the page limit.',
    attachmentIds: [],
  });
  runOutbox(); // fails quietly and schedules a retry

  // In-app: exactly one new notification, for the reply, none for the note (FR-041).
  await requester.reload();
  expect(await unread()).toBe(before + 1);
  await expect(bell).toHaveAttribute('aria-label', label(before + 1));
  await bell.click();
  await expect(
    requester.getByRole('menuitem', { name: new RegExp(`${ref} · Support replied`) }),
  ).toBeVisible();
  await requester.getByRole('menuitem', { name: new RegExp(`${ref} · Support replied`) }).click();
  await expect(requester).toHaveURL(new RegExp(`/tickets/${ref}$`));
  await expect(bell).toHaveAttribute('aria-label', label(before));

  // Mail comes back: the reply is delivered after the backoff, exactly once.
  await startMailpit();
  runOutbox('+2m');
  runOutbox('+10m');
  const replies = (await inbox()).filter((m) => m.Subject === `[iSUPPORT] ${ref}: Support replied`);
  expect(replies).toHaveLength(1);
  expect(replies[0]!.To[0]!.Address).toBe('requester.region2.test@isupport.local');
  expect(JSON.stringify(await inbox())).not.toMatch(/Pagination bug|page limit/);

  // The centre lists it, grouped under Today.
  await requester.goto('/notifications');
  await expect(requester.getByRole('heading', { level: 2, name: 'Today' })).toBeVisible();
  await expect(
    requester.getByRole('button', { name: new RegExp(`${ref} · Support replied`) }),
  ).toBeVisible();
  const axe = await new AxeBuilder({ page: requester })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );
});

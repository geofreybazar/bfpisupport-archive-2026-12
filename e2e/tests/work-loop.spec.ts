import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';

// US3 (quickstart V6, V8). Development seed: FIIS routes to the ICT Systems Team (agent.test, lead.test).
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

async function openAssign(page: Page, ref: string) {
  await page.goto(`/tickets/${ref}`);
  await page.getByRole('button', { name: 'Assign', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('#field-teamId')).not.toHaveValue('');
  const agentOption = dialog.locator('#field-assigneeId option', { hasText: /Agent/ }).first();
  await dialog
    .locator('#field-assigneeId')
    .selectOption((await agentOption.getAttribute('value'))!);
  await dialog.getByRole('radio', { name: /^Medium/ }).check();
  return dialog;
}

test('two people assign at once, then the agent works the ticket to resolution', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const subject = `FIIS map layer missing ${Date.now().toString(36)}`;

  const requester = await as(browser, 'requester.region2.test@isupport.local');
  await requester.goto('/tickets/new');
  await requester.getByRole('radio', { name: /System Bug \/ Error/ }).check();
  await requester.getByRole('combobox', { name: /Affected system/ }).fill('FIIS');
  await requester.getByRole('option', { name: 'FIIS' }).click();
  await requester.getByLabel(/^Subject/).fill(subject);
  await requester
    .getByLabel(/^Description/)
    .fill('The hydrant layer no longer shows on the incident map.');
  await requester.getByRole('button', { name: 'Submit ticket' }).click();
  await expect(requester).toHaveURL(/submitted\/ISP-/);
  const ref = (await requester.getByTestId('reference-number').textContent())!;

  // V8: both open Assign on the same version; the second save is refused, nothing is overwritten.
  const triage = await as(browser, 'triage.test@isupport.local');
  const lead = await as(browser, 'lead.test@isupport.local');
  const first = await openAssign(triage, ref);
  const second = await openAssign(lead, ref);
  await first.getByRole('button', { name: 'Assign ticket' }).click();
  await expect(first).toBeHidden();
  await second.getByRole('button', { name: 'Assign ticket' }).click();
  await expect(second.getByRole('alert')).toContainText(
    'This ticket changed while you were working.',
  );
  await second.getByRole('alert').getByRole('button', { name: 'Close' }).click();

  // V6: the agent starts, notes, asks, and resolves.
  const agent = await as(browser, 'agent.test@isupport.local');
  await agent.goto(`/tickets/${ref}`);
  await agent.getByRole('button', { name: 'Start work' }).click();
  await expect(agent.getByText('Work started.')).toBeVisible();
  await expect(agent.getByRole('radio', { name: /Internal note/ })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await agent.getByLabel('Internal note').fill('Layer config was reset by the last deploy.');
  await agent.getByRole('button', { name: 'Add note' }).click();
  await expect(agent.getByText('Internal · not visible to requester')).toBeVisible();
  await agent.getByRole('radio', { name: 'Reply to requester' }).click();
  await agent.getByLabel('Reply to requester').fill('Which station map are you using?');
  await agent.getByRole('checkbox', { name: "Wait for the requester's reply" }).check();
  await agent.getByRole('button', { name: 'Send reply' }).click();
  await expect(agent.getByText('Pending User Response').first()).toBeVisible();
  const axe = await new AxeBuilder({ page: agent })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual(
    [],
  );

  // The requester sees the question from the team, not the note or the agent's name (FR-041, FR-069a).
  await requester.goto(`/tickets/${ref}`);
  await expect(requester.getByText('Support asked you a question. Reply below.')).toBeVisible();
  await expect(requester.getByText('Which station map are you using?')).toBeVisible();
  await expect(requester.getByText(/^Support team: ICT Systems Team/).first()).toBeVisible();
  await expect(requester.getByText(/Layer config/)).toHaveCount(0);
  await expect(requester.getByText(/Agent/)).toHaveCount(0);
  await requester.getByLabel('Your reply').fill('The Quezon City station map.');
  await requester.getByRole('button', { name: 'Send reply' }).click();
  await expect(requester.getByText('Being worked on').first()).toBeVisible();

  await agent.reload();
  await agent.getByRole('button', { name: 'Mark resolved' }).click();
  const resolve = agent.getByRole('dialog');
  await resolve
    .getByLabel(/^What was done/)
    .fill('Restored the hydrant layer in the map configuration.');
  await resolve.getByRole('button', { name: 'Mark resolved' }).click();
  await expect(resolve).toBeHidden();

  await requester.reload();
  await expect(
    requester.getByText('Restored the hydrant layer in the map configuration.'),
  ).toBeVisible();
});

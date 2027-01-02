// F0.9 / F0.11 e2e smoke: an invited admin gets in with password + TOTP, sees the shell from the Main
// mockup in EN and 中文, navigates, adds a passkey and signs in with it (ADR-002 passkey gap).
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Secret, TOTP } from 'otpauth';
import QRCode from 'qrcode';
import { readXlsxParts } from '@ocs/testing';
import { acceptInvite } from '../accept-invite.ts';
import { MARKET_API_PORT } from '../playwright.config.ts';

const PASSWORD = 'correct horse battery staple';

// The side navigation folds its sections (Vlad, 7 Dec); the tests open every section so links are clickable.
const ALL_SECTIONS = ['projects', 'work', 'commercial', 'external', 'system'].map((g) => `nav.group.${g}`);
let clients = 0;
const openSections = async (context: BrowserContext) => {
  // One client address per browser context, as a reverse proxy would set it (audit H1: per-client sign-in limits).
  await context.setExtraHTTPHeaders({ 'x-e2e-client': `10.0.1.${String(++clients % 250)}` });
  await context.addInitScript((open) => {
    localStorage.setItem('ocs.nav.open', JSON.stringify(open));
  }, ALL_SECTIONS);
};
const contextWithSections = async (browser: Browser) => {
  const context = await browser.newContext();
  await openSections(context);
  return context;
};
test.beforeEach(async ({ context }) => {
  await openSections(context);
});
let totp: TOTP;

const code = () => totp.generate();
const code_ = code;

async function expectShell(page: Page) {
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test('a signed-out visitor is sent to sign-in', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('invited admin: accept invitation, set up TOTP, land in the shell', async ({ page }) => {
  await page.goto(`/accept-invitation#${process.env.OCS_E2E_INVITE_TOKEN ?? ''}`);
  await page.getByLabel('Your name').fill('Person 01');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByLabel('Repeat password').fill(`${PASSWORD}x`);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('The two passwords are different.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Show password' }).click();
  await expect(page.getByLabel('Repeat password')).toHaveAttribute('type', 'text');
  await page.getByLabel('Repeat password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Set up two-factor authentication' })).toBeVisible();
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('img', { name: 'QR code for the authenticator app' })).toBeVisible();
  const secret = (await page.getByTestId('totp-secret').textContent()) ?? '';
  totp = new TOTP({ secret: Secret.fromBase32(secret.trim()) });
  await page.getByLabel('Code from your authenticator app').fill(code());
  await page.getByRole('button', { name: 'Confirm' }).click();

  await expectShell(page);
  await expect(page.getByTestId('signed-in-user')).toContainText('Admin');
  await page.screenshot({ path: 'test-results/shell-en.png', fullPage: true });
});

test('the shell switches to 中文 and back, and navigation marks the current screen', async ({ page }) => {
  await signInWithPassword(page);
  await page.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(page.getByRole('link', { name: '今日' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: '今日' })).toBeVisible();
  await expect(page.getByTestId('signed-in-user')).toContainText('管理员');
  await page.screenshot({ path: 'test-results/shell-zh.png', fullPage: true });
  await page.getByRole('button', { name: '切换为英文' }).click();

  // Interface revision (21 Dec): one menu item per area; it stays marked on every tab of its area.
  const main = page.getByRole('navigation', { name: 'Main' });
  await expect(main.getByRole('link')).toHaveText([
    'Today',
    'Projects',
    'Installation schedule',
    'Decisions',
    'Cases',
    'Commercial',
    'Reports',
    'Knowledge',
    'Guide',
    'Admin',
    'AI agents',
  ]);
  await main.getByRole('link', { name: 'Guide' }).click();
  await page.getByRole('link', { name: 'The way of a store' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('The way of a store');
  const first = page.getByRole('article').getByRole('img').first();
  await first.scrollIntoViewIfNeeded();
  await expect.poll(() => first.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/guide-en.png' });
  await main.getByRole('link', { name: 'Reports' }).click();
  await page.getByRole('navigation', { name: 'Reports' }).getByRole('link', { name: 'Company feed' }).click();
  await expect(main.getByRole('link', { name: 'Reports' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { level: 1, name: 'Company feed' })).toBeVisible();
});

test('a passkey can be added and then used to sign in', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  await signInWithPassword(page);
  await page.getByRole('button', { name: 'Add a passkey' }).click();
  await expect(page.getByText('Passkey added.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await page.getByRole('button', { name: 'Sign in with a passkey' }).click();
  await expectShell(page);
});

test('Projects: the client summary (was Portfolio) on top, one row per client (Vlad, 9 and 21 Dec)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('button', { name: 'Clients', exact: true }).click(); // closed: the stores come first (D-69)
  const clients = page.getByRole('region', { name: 'Clients' });
  for (const client of ['Client A', 'Client B', 'Client C']) {
    await expect(clients.getByRole('cell', { name: new RegExp(client) })).toBeVisible();
  }
  await expect(clients.getByRole('columnheader', { name: 'Next installation' })).toBeVisible();
  await expect(clients.getByRole('cell', { name: 'CLIENTA-ES-MAD-001' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/portfolio-en.png', fullPage: true });
});

test('Actions shows open actions in columns with owner, date and source (E5)', async ({ page }) => {
  await signInWithPassword(page);
  await page.goto('/actions'); // the old address still works; Team is its tab on Today (Vlad, 22 Dec)
  for (const column of [/^Open · 2$/, /^Waiting on someone · 1$/]) {
    await expect(page.getByRole('heading', { level: 2, name: column })).toBeVisible();
  }
  await expect(page.getByText('Provide the floor plan')).toBeVisible();
  await expect(page.getByText('Source: Mail · Message 0001')).toBeVisible();
  await expect(page.getByText('Overdue')).toBeVisible();
  await page.screenshot({ path: 'test-results/actions-en.png', fullPage: true });
  // The signed-in admin owns none of the seeded actions.
  await page.getByRole('link', { name: 'Mine', exact: true }).click();
  await expect(page.getByRole('region', { name: 'My work' })).toBeVisible();
  await expect(page.getByText('Provide the floor plan')).toBeHidden();
});

test('a Site page shows its timeline with the source on every item (E5 AC4)', async ({ page }) => {
  await signInWithPassword(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  // Overview first (Vlad, 13 Nov): a tile per topic, each opening its tab.
  await expect(page.getByRole('link', { name: /^Open actions/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/site-overview-en.png', fullPage: true });
  await page.getByRole('link', { name: /^Last visit/ }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Timeline & comments' })).toBeVisible();
  const timeline = page.getByRole('region', { name: 'Timeline & comments' });
  await expect(timeline.getByText('Provide the floor plan')).toBeVisible();
  await expect(page.getByText('Source: Mail · Message 0001')).toBeVisible();
  await expect(page.getByText('Source: Site visit')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }),
  ).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: 'test-results/site-en.png', fullPage: true });
});

test('a PM comments on a Site with a mention turns it into an action and records a visit; an admin may not comment (E5 AC2, AC3)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).click();
  await page.getByRole('link', { name: 'Discussion', exact: true }).click();
  await page.getByLabel('Comment', { exact: true }).fill('Admins do not comment');
  await page.getByRole('button', { name: 'Add comment' }).click();
  await expect(page.getByText('Your role may not comment on projects.')).toBeVisible();

  // The admin invites a PM, who joins with password + TOTP and comments, mentioning the admin.
  const res = await page.request.post('/api/users/invitations', {
    data: { email: 'pm.e2e@example.com', roles: ['pm'] },
  });
  expect(res.status()).toBe(201);
  const { link } = (await res.json()) as { link: string };
  const pm = await (await contextWithSections(browser)).newPage();
  await pm.goto(link);
  await expect(pm.getByLabel('Your name')).toBeVisible();
  await pm.getByLabel('Your name').fill('Person 02');
  await pm.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await pm.getByLabel('Repeat password').fill(PASSWORD);
  await pm.getByRole('button', { name: 'Create account' }).click();
  await expect(pm.getByRole('heading', { name: 'Set up two-factor authentication' })).toBeVisible();
  await pm.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await pm.getByRole('button', { name: 'Continue' }).click();
  await expect(pm.getByRole('img', { name: 'QR code for the authenticator app' })).toBeVisible();
  const secret = (await pm.getByTestId('totp-secret').textContent()) ?? '';
  const pmTotp = new TOTP({ secret: Secret.fromBase32(secret.trim()) });
  await pm.getByLabel('Code from your authenticator app').fill(pmTotp.generate());
  await pm.getByRole('button', { name: 'Confirm' }).click();
  await expect(pm.getByTestId('signed-in-user')).toContainText('Person 02');

  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).click();
  await pm.getByRole('link', { name: 'Discussion', exact: true }).click();
  await pm.getByLabel('Comment', { exact: true }).fill('Ceiling height checked — 4.2 m');
  await pm.getByRole('checkbox', { name: 'Person 01' }).check();
  await pm.getByRole('button', { name: 'Add comment' }).click();
  const item = pm.getByRole('listitem').filter({ hasText: 'Ceiling height checked — 4.2 m' });
  await expect(item).toBeVisible();
  await expect(item.getByText('Source: Entered by hand')).toBeVisible();
  await expect(pm.getByLabel('Comment', { exact: true })).toHaveValue('');
  await pm.screenshot({ path: 'test-results/site-comment-en.png', fullPage: true });

  // "Make it an action": owner and due date; the action shows on the timeline and on Actions.
  await item.getByRole('button', { name: 'Make it an action' }).click();
  await item.getByLabel('Owner').selectOption({ label: 'Person 02' });
  await item.getByLabel('Due date').fill('2099-11-20');
  await item.getByRole('button', { name: 'Create action' }).click();
  const action = pm
    .getByRole('listitem')
    .filter({ hasText: 'Action' })
    .filter({ hasText: 'Ceiling height checked — 4.2 m' });
  await expect(action.getByText('Source: Comment')).toBeVisible();
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' }).click();
  await expect(
    pm.getByRole('region', { name: 'My work' }).getByText('Ceiling height checked — 4.2 m'),
  ).toBeVisible();
  await expect(pm.getByRole('region', { name: 'My work' }).getByText('Fri 20 Nov 2099')).toBeVisible();

  // Record a visit (SOP-DEL-03 §5.1): a shortfall without a reason is refused; with it, the record and its
  // action item land on the timeline.
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).click();
  await pm.getByRole('link', { name: 'Discussion', exact: true }).click();
  await pm.getByRole('button', { name: 'Record a visit' }).click();
  await pm.getByLabel('Attendee').fill('Person 02');
  await pm.getByRole('button', { name: 'Add attendee' }).click();
  await pm.getByLabel('Attendee').nth(1).fill('Person B');
  await pm.getByLabel(/^Executive summary/).fill('Coverage checked after the switch upgrade');
  await pm.getByLabel(/^Decided/).fill('Remaining zones checked next visit');
  await pm.getByLabel(/^Agreed with/).fill('Person B');
  await pm.getByLabel('Covered (X)').fill('6');
  await pm.getByLabel('Of (Y)').fill('20');
  await pm.getByLabel('Action item').fill('Send the fibre spec to client IT');
  await pm.getByLabel('Owner').selectOption({ label: 'Person 02' });
  await pm.getByLabel('Due date').fill('2099-11-27');
  await pm.getByRole('button', { name: 'Save visit record' }).click();
  await expect(pm.getByText(/^The record was not accepted/)).toBeVisible();
  await pm.getByLabel('Why the rest was not covered').fill('No access to the top floor');
  await pm.getByRole('button', { name: 'Save visit record' }).click();
  const visit = pm.getByRole('listitem').filter({ hasText: 'Coverage checked after the switch upgrade' });
  await expect(visit.getByText(/Site visit · coverage 6 of 20/)).toBeVisible();
  await expect(
    pm
      .getByRole('listitem')
      .filter({ hasText: 'Send the fibre spec to client IT' })
      .getByText('Source: Site visit'),
  ).toBeVisible();
  await pm.screenshot({ path: 'test-results/site-visit-en.png', fullPage: true });

  // E3 (SOP-DEL-04 §1): no installation date before the card is complete; steps go in order.
  await pm.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await pm.getByRole('link', { name: 'Lifecycle', exact: true }).click();
  await pm.getByRole('button', { name: 'Plan the date', exact: true }).click();
  await pm.getByLabel('Planned installation').fill('2026-12-15');
  await expect(pm.getByRole('button', { name: 'Set installation date' })).toBeDisabled();
  await expect(pm.getByText(/^Record "Card complete" first/)).toBeVisible();
  // A later step names what is not recorded yet, before the person presses.
  await pm.getByRole('button', { name: 'Record a step', exact: true }).click();
  await pm.getByLabel('Step', { exact: true }).selectOption('readiness_confirmed');
  await expect(pm.getByText('Not recorded yet: Card received, Card complete')).toBeVisible();
  for (const [step, label] of [
    ['card_received', 'Card received'],
    ['card_complete', 'Card complete'],
  ] as const) {
    await pm.getByLabel('Step', { exact: true }).selectOption(step);
    // SOP-DEL-04 §3 step 4: the step says what the site form holds; none is open here, and it blocks nothing.
    if (step === 'card_complete')
      await expect(pm.getByText('No form with the site data is open for this store.')).toBeVisible();
    await pm.getByLabel('Date', { exact: true }).fill('2026-11-16');
    await pm.getByRole('button', { name: 'Record step' }).click();
    await expect(pm.getByRole('row', { name: new RegExp(`^${label} Mon 16 Nov`) })).toBeVisible();
    if (step === 'card_received')
      await pm.getByRole('button', { name: 'Record a step', exact: true }).click();
  }
  // D-92: a wrong date is put right with a reason; the step says what it was.
  await pm.getByRole('button', { name: 'Correct: Card received' }).click();
  await pm.getByLabel('Date', { exact: true }).fill('2026-11-13');
  await pm.getByLabel('Confirmed by').selectOption('email');
  await pm.getByLabel('Evidence', { exact: true }).fill('E-mail of 13 Nov');
  await expect(pm.getByRole('button', { name: 'Save the correction' })).toBeDisabled();
  await pm.getByLabel('Why it is corrected').fill('The day of typing was recorded');
  await pm.screenshot({ path: 'test-results/correct-step-en.png', fullPage: true });
  await pm.getByRole('button', { name: 'Save the correction' }).click();
  await expect(
    pm.getByRole('row', { name: /^Card received Fri 13 Nov .*Corrected, was: 2026-11-16/ }),
  ).toBeVisible();
  await pm.getByRole('button', { name: 'Plan the date', exact: true }).click();
  await pm.getByLabel('Planned installation').fill('2026-12-15');
  await pm.getByRole('button', { name: 'Set installation date' }).click();
  await expect(pm.getByText(/^Planned installation: Tue 15 Dec/)).toBeVisible();
  // R8 (D-44 (4)): the PM records that the date is agreed with the market.
  await expect(pm.getByText(/not agreed with the market yet/)).toBeVisible();
  // The market agreed it earlier (e.g. by e-mail): the PM gives that day (Vlad, review of PR 225).
  await pm.getByLabel('Agreed on (optional)').fill('2026-11-20');
  await pm.getByRole('button', { name: 'Date agreed with the market' }).click();
  await expect(pm.getByText(/agreed with the market on Fri 20 Nov/)).toBeVisible();
  // The header shows the last step and the date, on every section (D-69).
  await pm.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(pm.getByRole('definition').filter({ hasText: 'Card complete' })).toBeVisible();
  await expect(pm.getByRole('definition').filter({ hasText: 'Tue 15 Dec' })).toBeVisible();
  await pm.getByRole('link', { name: 'Record a step', exact: true }).click();
  await expect(pm.getByRole('complementary', { name: 'Record a step' })).toBeVisible();
  await expect(pm.getByText(/^Planned installation: Tue 15 Dec/)).toBeVisible();
  await pm.getByRole('link', { name: 'Devices and network', exact: true }).click();
  await expect(
    pm.getByRole('region', { name: 'Devices & network' }).getByText(/^No devices yet/),
  ).toBeVisible();
  // D-29 fallback and D-31: register a device by SN, then set its firmware; an issue is the engineer's to record.
  const tool = async (name: string) => {
    await pm.getByRole('button', { name, exact: true }).click();
    return pm.getByRole('complementary', { name, exact: true });
  };
  const add = await tool('Add a device by SN');
  await add.getByLabel('Serial').fill('SN-E2E-0001');
  await add.getByLabel('Model', { exact: true }).fill('G6');
  await add.getByRole('button', { name: 'Register device' }).click();
  await expect(pm.getByRole('cell', { name: 'SN-E2E-0001' })).toBeVisible();
  const versions = await tool('Firmware and algorithm version');
  await versions.getByRole('checkbox', { name: 'SN-E2E-0001' }).check();
  await versions.getByLabel('Firmware', { exact: true }).fill('3.2.1');
  await pm.getByRole('button', { name: 'Save versions' }).click();
  await expect(pm.getByRole('cell', { name: /^3\.2\.1/ })).toBeVisible();
  // E4 AC2: a list pasted from Excel; the preview comes first, the import does the same.
  await tool('Import a device list');
  await pm
    .getByLabel('Device list', { exact: true })
    .fill('SN\tModel\tPort\tShelf\nSN-E2E-0001\t\t12\t1\nSN-E2E-0003\t\t\t2');
  await expect(pm.getByText('Columns left out: Shelf.')).toBeVisible();
  await pm.getByRole('button', { name: 'Preview' }).click();
  const preview = pm.getByRole('table', { name: 'What the import will do' });
  await expect(preview.getByRole('row', { name: /SN-E2E-0001 Changed switchPort: — → 12/ })).toBeVisible();
  await expect(
    preview.getByRole('row', { name: /SN-E2E-0003 Left out a new device needs its model/ }),
  ).toBeVisible();
  await pm.getByLabel('Where the list comes from').fill('As-built list 0001');
  await pm.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(pm.getByText('Imported.')).toBeVisible();
  const issue = await tool('Known firmware problem (engineer)');
  await issue.getByLabel('What goes wrong').fill('Counts drop after 72 h');
  await issue.getByLabel('Model', { exact: true }).fill('G6');
  await issue.getByLabel('Firmware', { exact: true }).fill('3.2.1');
  await pm.getByRole('button', { name: 'Record problem' }).click();
  await expect(pm.getByText('Your role cannot change this.')).toBeVisible();
  await pm.getByRole('link', { name: 'Devices and network', exact: true }).click();
  await expect(pm.getByRole('heading', { level: 2, name: 'Network', exact: true })).toBeVisible();
  await pm.getByRole('link', { name: 'Overview', exact: true }).click();
  // The settings are text to read; one line opens to change it (visual audit of 25 Dec).
  // E4 (Vlad, 3 Nov): alerts need the mall; linking it and ticking the box saves both.
  await pm.getByRole('button', { name: 'Change: Mall on the device platform' }).click();
  await pm.getByRole('checkbox', { name: /offline more than 24 h/ }).check();
  await pm.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(pm.getByText('Link the mall first: alerts need it.')).toBeVisible();
  await pm.getByRole('textbox', { name: 'Mall on the device platform' }).fill('mall-a');
  await pm.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(pm.getByText('Offline alerts: On')).toBeVisible();
  await expect(pm.getByRole('textbox', { name: 'Mall on the device platform' })).toBeHidden();
});

test('a director sets the gates of a client and a country; an admin may not see them (D-32)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Gate templates' }).click();
  await expect(page.getByText('Only a director or sponsor can see gate templates.')).toBeVisible();
  // D-33: the admin sets up the token-check client once; the secret is shown once for the secret store.
  await page.getByRole('tab', { name: 'AI connections' }).click();
  await page.getByRole('button', { name: 'Create the token-check client' }).click();
  await expect(page.getByTestId('agent-client-id')).not.toBeEmpty();
  await expect(page.getByText(/^Shown only now/)).toBeVisible();

  const director = await join(browser, page, 'director.e2e@example.com', 'Person 03', ['director']);
  await director.getByRole('link', { name: 'Admin' }).click();
  // MI-1: the seed loaded the Market Input template v2, so a second load is refused.
  await director.getByRole('tab', { name: 'Market Input template' }).click();
  await director.getByRole('button', { name: 'Load template v2' }).click();
  await expect(director.getByText('This template is already loaded.')).toBeVisible();
  // SOP-DEL-04 §3: the Site Information Cards of the two client packs.
  for (const pack of ['CIP-S', 'CIP-L']) {
    const loaded = director.waitForResponse((r) => r.url().includes('/forms/templates/site-card-'));
    await director.getByRole('button', { name: `Load site card (${pack})` }).click();
    expect((await loaded).status()).toBe(201);
    await expect(director.getByText('The template is loaded.')).toBeVisible();
  }
  await director.getByRole('tab', { name: 'Gate templates' }).click();
  await expect(director.getByText('No gate templates yet.')).toBeVisible();
  // Base template: two gates, typed in reverse and reordered; the key comes from the name.
  await director.getByRole('button', { name: 'Set the gates of a scope' }).click();
  await director.getByLabel('Template name').fill('Standard');
  await director.getByLabel('Gate 1', { exact: true }).fill('Training done');
  await director.getByRole('button', { name: 'Add gate' }).click();
  await director.getByLabel('Gate 2', { exact: true }).fill('Site survey');
  await expect(director.getByLabel('Key of gate 2')).toHaveValue('site_survey');
  await director.getByRole('button', { name: 'Move up gate 2' }).click();
  await director.getByRole('button', { name: 'Save template' }).click();
  await expect(director.getByText('Saved.')).toBeVisible();
  const base = director.getByRole('row', { name: /^All projects \(base\) Standard/ });
  await expect(base.getByText('Site survey → Training done')).toBeVisible();
  // The same client in Spain gets its own gates.
  await director.getByRole('button', { name: 'Set the gates of a scope' }).click();
  await director.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await director.getByLabel('Country').fill('es');
  await director.getByLabel('Template name').fill('Client A Spain');
  await director.getByRole('button', { name: 'Add gate' }).click();
  await director.getByLabel('Gate 3', { exact: true }).fill('Landlord sign-off');
  await director.getByRole('button', { name: 'Save template' }).click();
  const spain = director.getByRole('row', { name: /^CLIENTA · ES Client A Spain/ });
  await expect(spain.getByText('Site survey → Training done → Landlord sign-off')).toBeVisible();
  await director.screenshot({ path: 'test-results/gate-templates-en.png', fullPage: true });
  await director.getByRole('button', { name: 'Archive: Client A Spain' }).click();
  await expect(spain).toBeHidden();
  await expect(base).toBeVisible();
});

test('Sales fills the Handover Card, sees what is missing and submits it (E2 AC1, SOP-DEL-01 §6)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const sales = await join(browser, page, 'sales.e2e@example.com', 'Person 04', ['sales']);
  await sales.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await sales.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await sales.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await sales.getByRole('link', { name: 'Intake', exact: true }).click();
  await expect(sales.getByText(/^No Handover Card yet/)).toBeVisible();
  await sales.getByRole('button', { name: 'Fill in the card' }).click();
  await sales.getByLabel('Project name').fill('Mall A counting');
  await sales.getByLabel('Project type').selectOption('new');
  await sales.getByLabel('Sales owner').selectOption({ label: 'Person 04' });
  // N/A without a reason is refused (Annex B: blanks are not accepted).
  await sales.getByLabel('State A1').selectOption('na');
  await sales.getByRole('button', { name: 'Save draft' }).click();
  await expect(sales.getByText(/^Check the entries/)).toBeVisible();
  await sales.getByLabel('State A1').selectOption('provided');
  await sales.getByLabel(/^Summary, folder link or N\/A reason A1$/).fill('Signed PO in the folder');
  await sales.getByRole('button', { name: 'Save draft' }).click();
  await expect(sales.getByText(/^Still missing before submission: A2, A3/)).toBeVisible();
  // D-28: now the Sales owner of the project, they see and write its restricted notes.
  await sales.getByLabel('Restricted note', { exact: true }).fill('Promised a second visit at no cost');
  await sales.getByRole('button', { name: 'Save restricted note' }).click();
  await expect(sales.getByRole('listitem').getByText('Promised a second visit at no cost')).toBeVisible();
  // Everything else provided; group F only as "recorded in the restricted notes".
  for (const select of await sales.getByLabel(/^State [A-G][1-9]$/).all()) {
    if ((await select.inputValue()) === 'none') await select.selectOption('provided');
  }
  await expect(sales.getByRole('row', { name: /^F1 Verbal commitments/ })).toContainText('restricted notes');
  // Annex B §3 and §8: who is who, and what is still open.
  await sales.getByLabel('Client (legal entity)').fill('Client A Iberia');
  await sales.getByRole('button', { name: 'Add a person' }).click();
  await sales.getByRole('group', { name: 'Person 1' }).getByLabel('Name').fill('Contact 01');
  await sales.getByRole('button', { name: 'Add an open item' }).click();
  await sales.getByLabel('Question, pending approval or blocker').fill('Who hires the lift?');
  await sales.getByLabel('Who settles it').selectOption({ label: 'Person 04' });
  await sales.getByLabel('Due', { exact: true }).fill('2027-01-15');
  await sales.getByRole('button', { name: 'Save draft' }).click();
  await expect(sales.getByText('Nothing missing: the card can be submitted.')).toBeVisible();
  await sales.getByRole('button', { name: 'Submit for intake review' }).click();
  await expect(sales.getByRole('listitem').filter({ hasText: 'Decision maker: Contact 01' })).toBeVisible();
  await expect(sales.getByText(/^Who hires the lift\? · Person 04 · Fri 15 Jan/)).toBeVisible();
  await expect(
    sales.getByText(/^Status: Submitted — under review · Version 1 · Package: Full/),
  ).toBeVisible();
  await expect(sales.getByRole('row', { name: /^A1 .*Provided Signed PO in the folder$/ })).toBeVisible();
  await expect(sales.getByRole('button', { name: 'Record decision' })).toHaveCount(0);
  await sales.screenshot({ path: 'test-results/intake-submitted-en.png', fullPage: true });
  // Another salesperson sees the card, never the notes.
  const other = await join(browser, page, 'sales69.e2e@example.com', 'Person 69', ['sales']);
  await other.goto(sales.url());
  await expect(other.getByText(/^Status: Submitted — under review/)).toBeVisible();
  await expect(other.getByRole('heading', { name: 'Restricted notes' })).toHaveCount(0);
});

test('the Delivery Director decides on the submitted card: a blocking item is refused as a condition (E2 AC2, SOP-DEL-01 §8)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  // SOP-DEL-01 §9: before the decision, the sponsor authorises a Conditional Start; the director may not.
  const sponsor = await join(browser, page, 'sponsor.e2e@example.com', 'Person 06', ['sponsor']);
  await sponsor.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await sponsor.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await sponsor.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await sponsor.getByRole('link', { name: 'Intake', exact: true }).click();
  await sponsor.getByRole('checkbox', { name: 'C3' }).check();
  await sponsor.getByLabel('Deadline (within 5 working days)').fill(new Date().toISOString().slice(0, 10));
  await sponsor.getByLabel(/^Written authorisation in DingTalk/).fill('DingTalk msg E2E-1');
  await sponsor.getByRole('button', { name: 'Authorise Conditional Start' }).click();
  await expect(sponsor.getByText(/^Conditional Start authorised: C3 missing/)).toBeVisible();
  const director = await join(browser, page, 'director2.e2e@example.com', 'Person 05', ['director']);
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await director.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await director.getByRole('link', { name: 'Intake', exact: true }).click();
  await director.getByLabel('Decision').selectOption('accepted_with_conditions');
  await director.getByRole('button', { name: 'Add condition' }).click();
  await director.getByLabel('Condition item 1').selectOption('A4');
  await director.getByLabel('What is missing, item 1').fill('Committed dates to follow');
  const today = new Date().toISOString().slice(0, 10);
  await director.getByLabel('Deadline, item 1').fill(today);
  await director.getByRole('button', { name: 'Record decision' }).click();
  await expect(director.getByText(/^Not allowed by SOP-DEL-01 §8/)).toBeVisible();
  await director.getByLabel('Condition item 1').selectOption('B2');
  await director.getByLabel('What is missing, item 1').fill('Secondary contact');
  await director.getByRole('button', { name: 'Record decision' }).click();
  await expect(director.getByText(/^Status: Accepted with conditions/)).toBeVisible();
  await expect(director.getByText(`B2: Secondary contact — by ${today} (open)`)).toBeVisible();
  // D-71: the director switches the handover off for the whole market, then on again.
  await director.getByRole('button', { name: /^Switch the handover off for/ }).click();
  await director.getByLabel('Reason', { exact: true }).last().fill('Running rollout');
  await director.getByRole('button', { name: /^Switch the handover off for/ }).click();
  await expect(director.getByText(/^The handover is off for all stores of this client/)).toBeVisible();
  await director.getByRole('button', { name: /^Switch the handover on for/ }).click();
  await director.getByLabel('Reason', { exact: true }).fill('Handover needed again');
  await director.getByRole('button', { name: /^Switch the handover on for/ }).click();
  await expect(director.getByRole('button', { name: /^Switch the handover off for/ })).toBeVisible();
  // D-105: and for the client in every country.
  for (const way of ['off', 'on']) {
    const button = director.getByRole('button', {
      name: `Switch it ${way} for the whole client, every country`,
    });
    await button.click();
    await director.getByLabel('Reason', { exact: true }).last().fill('One rule for all stores');
    await button.click();
    await expect(director.getByText(/in every country, since/)).toHaveCount(way === 'off' ? 1 : 0);
  }
  await expect(director.getByRole('button', { name: /^Switch the handover off for/ })).toBeVisible();
  await director.screenshot({ path: 'test-results/intake-decided-en.png', fullPage: true });
  // SOP-DEL-01 §12: the submission is in the Intake Register.
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports' }).click();
  await director
    .getByRole('navigation', { name: 'Reports' })
    .getByRole('link', { name: 'Intake Register' })
    .click();
  await expect(
    director.getByRole('row', { name: /^CLIENTA-ES-MAD-001 1 .* Accepted with conditions/ }),
  ).toBeVisible();
  await director.screenshot({ path: 'test-results/intake-register-en.png', fullPage: true });
});

test('Sales disputes a returned card and the sponsor upholds the return (SOP-DEL-01 §9)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const open = async (p: Page) => {
    await p.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
    await p.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).click();
    await p.getByRole('link', { name: /^(Installation|History)$/ }).click();
    await p.getByRole('link', { name: 'Intake', exact: true }).click();
  };
  const sales = await join(browser, page, 'sales2.e2e@example.com', 'Person 07', ['sales']);
  await open(sales);
  await sales.getByRole('button', { name: 'Fill in the card' }).click();
  await sales.getByLabel('Project name').fill('Mall A second site');
  await sales.getByLabel('Project type').selectOption('new');
  for (const select of await sales.getByLabel(/^State [A-G][1-9]$/).all())
    await select.selectOption('provided');
  await sales.getByRole('button', { name: 'Save draft' }).click();
  await expect(sales.getByText('Nothing missing: the card can be submitted.')).toBeVisible();
  await sales.getByRole('button', { name: 'Submit for intake review' }).click();
  const director = await join(browser, page, 'director3.e2e@example.com', 'Person 08', ['director']);
  await open(director);
  await director.getByLabel('Decision').selectOption('returned');
  await director.getByLabel(/^Gaps or reasons/).fill('Floor plans are outdated');
  await director.getByRole('button', { name: 'Record decision' }).click();
  await expect(director.getByText(/^Status: Returned/)).toBeVisible();
  // Sales disputes the return once; the sponsor has 2 working days.
  await sales.reload();
  await sales.getByLabel('Why the return is wrong').fill('Plans were updated last week');
  await sales.getByRole('button', { name: 'Dispute this return' }).click();
  await expect(
    sales.getByText(/^Disputed: "Plans were updated last week"\. The sponsor decides by/),
  ).toBeVisible();
  await sales.getByRole('button', { name: 'Uphold the return' }).click();
  await expect(sales.getByText(/^Sales raises a dispute; only the sponsor decides it/)).toBeVisible();
  const sponsor = await join(browser, page, 'sponsor2.e2e@example.com', 'Person 09', ['sponsor']);
  await open(sponsor);
  await sponsor.getByLabel('Note on the decision (optional)').fill('Plans still show the old layout');
  await sponsor.getByRole('button', { name: 'Uphold the return' }).click();
  await expect(
    sponsor.getByText('Dispute decided: the return is upheld. Plans still show the old layout'),
  ).toBeVisible();
  await sponsor.screenshot({ path: 'test-results/intake-dispute-en.png', fullPage: true });
});

test('a director leaves a task in a project for a PM; the PM sees it in Mine and marks it done (D-36)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.tasks.e2e@example.com', 'Person 10', ['pm']);
  const director = await join(browser, page, 'director.tasks.e2e@example.com', 'Person 11', ['director']);
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await director.getByRole('link', { name: 'Open items', exact: true }).click();
  await director.getByLabel('Task', { exact: true }).fill('Enter the client PO and DPIA status');
  await director.getByLabel('For whom').selectOption({ label: 'Person 10' });
  await director.getByLabel('Due date').fill(new Date().toISOString().slice(0, 10));
  await director.getByRole('button', { name: 'Create task' }).click();
  await expect(
    director.getByRole('list', { name: 'Actions' }).getByText('Enter the client PO and DPIA status'),
  ).toBeVisible();
  // Today is open already: it reads the work again when the person comes back to the tab.
  await pm.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(
    pm.getByRole('region', { name: 'My work' }).getByText('Enter the client PO and DPIA status'),
  ).toBeVisible();
  await pm.getByRole('button', { name: 'Done: Enter the client PO and DPIA status' }).click();
  await expect(pm.getByText('Enter the client PO and DPIA status')).toBeHidden();
});

test('a PM records a client PO in GBP, sees it in EUR and archives it (E13, D-34 N2)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.commercial.e2e@example.com', 'Person 12', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  // The left menu has a "Commercial" entry too; the tab is in the project's own sections.
  await pm
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Commercial' })
    .click();
  await expect(pm.getByText('No quotation, PO, DPIA, invoice or price recorded yet.')).toBeVisible();
  await pm.getByRole('button', { name: 'Add a record' }).click();
  await pm.getByLabel('Number').fill('PO-E2E-1');
  await pm.getByLabel('Date').fill('2026-11-20');
  await pm.getByLabel('Amount').fill('1200.00');
  await pm.getByLabel('Currency (ISO code)').fill('GBP');
  await pm.getByLabel('Rate: EUR per 1 unit').fill('1.16');
  await pm.getByRole('button', { name: 'Save record' }).click();
  const row = pm.getByRole('row', { name: /^Client PO PO-E2E-1 Received/ });
  await expect(row).toContainText('1200.00 GBP');
  await expect(row).toContainText(/1392\.00 EUR \(rate 1\.160000, Fri 20 Nov( 2026)?\)/);
  // D-46: the PO itself next to its line.
  await row
    .getByLabel('Attach file: Client PO PO-E2E-1')
    .and(pm.locator('input'))
    .setInputFiles({ name: 'PO-E2E-1.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });
  await expect(row.getByRole('link', { name: 'PO-E2E-1.pdf' })).toBeVisible();
  // D-68: the quotation we issued to the client, next to the PO.
  await pm.getByRole('button', { name: 'Add a record' }).click();
  await pm.getByLabel('Record', { exact: true }).selectOption({ label: 'Client quotation' });
  await pm.getByLabel('Number').fill('Q-E2E-1');
  await pm.getByLabel('Date').fill('2026-11-10');
  await pm.getByLabel('Amount').fill('1200.00');
  await pm.getByRole('button', { name: 'Save record' }).click();
  await expect(pm.getByRole('row', { name: /^Client quotation Q-E2E-1 Issued/ })).toContainText(
    '1200.00 GBP',
  );
  // The PO comparison picks the new quotation up at once.
  await expect(pm.getByRole('region', { name: /PO-E2E-1/ })).toContainText('Q-E2E-1');
  await pm.getByRole('button', { name: 'Add a record' }).click();
  await pm.getByLabel('Number').fill('Q-E2E-1');
  await pm.getByLabel('Amount').fill('1200.00');
  await pm.getByRole('button', { name: 'Save record' }).click();
  await expect(pm.getByText('A quotation number can be recorded once per client.')).toBeVisible();
  await pm.screenshot({ path: 'test-results/commercial-en.png', fullPage: true });
  // E13 overview: the left-menu Commercial page lists the project and drills into its Commercial tab.
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Commercial' }).click();
  await expect(
    pm.getByRole('row', { name: /^CLIENTA-ES-MAD-001 1 · 1392\.00 EUR 1 · 1392\.00 EUR/ }),
  ).toBeVisible();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  // E12: job → two quotes → comparison cheapest first in EUR → CEO approval → scheduled.
  await pm
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Devices and network' })
    .click();
  await expect(pm.getByText('No installer job yet.')).toBeVisible();
  await pm.getByRole('button', { name: 'New installer job' }).click();
  await pm.getByLabel('Sensors').fill('4');
  await pm.getByLabel('SOW version').fill('v1');
  await pm.getByRole('button', { name: 'Create job' }).click();
  await expect(pm.getByRole('heading', { name: 'Partial installation, 4 sensors — Planned' })).toBeVisible();
  for (const [installer, price] of [
    ['Installer Company 01', '95'],
    ['Installer Company 02', '80'],
  ] as const) {
    await pm.getByRole('button', { name: 'Add a quote' }).click();
    await pm.getByLabel('Installer', { exact: true }).selectOption({ label: installer });
    await pm.getByLabel('Description 1').fill('Mount and cable a sensor');
    await pm.getByLabel('Quantity 1').fill('4');
    await pm.getByLabel('Unit price 1').fill(price);
    await pm.getByLabel('Quote date').fill('2026-11-27');
    await pm.getByRole('button', { name: 'Save quote' }).click();
    await expect(pm.getByRole('cell', { name: installer, exact: true })).toBeVisible();
  }
  const rows = pm.getByRole('region', { name: 'Installers' }).getByRole('row');
  await expect(rows.nth(1)).toContainText('Installer Company 02');
  await expect(rows.nth(1)).toContainText('320.00 EUR');
  // R29 (D-44): two quotes are too few to compare against an average (review of #136).
  await expect(pm.getByRole('columnheader', { name: 'Per sensor vs average' })).toBeVisible();
  await expect(rows.nth(1)).toContainText('Fewer than 3 to compare');
  await pm.getByRole('button', { name: 'CEO approval of the chosen quote' }).click();
  await pm.getByLabel('Approval reference (DingTalk OA or message)').fill('OA-E2E-1');
  await pm.getByLabel('Approved on').fill('2026-11-27');
  await pm.getByRole('button', { name: 'Record approval' }).click();
  await expect(pm.getByRole('heading', { name: 'Partial installation, 4 sensors — Approved' })).toBeVisible();
  await pm.getByRole('button', { name: 'Move the job on' }).click();
  await pm.getByLabel('Installation date').fill('2026-12-01');
  await pm.getByRole('button', { name: 'Save status' }).click();
  await expect(
    pm.getByRole('heading', { name: 'Partial installation, 4 sensors — Scheduled' }),
  ).toBeVisible();
  // E12 AC7 (D-56 (1)): after the visit, the installer's invoice is checked against the approved 320.00 EUR (at most
  // +10 %), then the payment request is recorded; one above the quote is refused with the amounts and disputed.
  await pm.getByRole('button', { name: 'Move the job on' }).click();
  await pm.getByLabel('Next status').selectOption({ label: 'Done' });
  await pm.getByRole('button', { name: 'Save status' }).click();
  await expect(pm.getByRole('heading', { name: 'Partial installation, 4 sensors — Done' })).toBeVisible();
  for (const [ref, amount] of [
    ['INV-E2E-1', '336.00'],
    ['INV-E2E-2', '400.00'],
  ] as const) {
    await pm.getByRole('button', { name: 'Record an invoice' }).click();
    await pm.getByLabel('Installer', { exact: true }).selectOption({ label: 'Installer Company 02' });
    await pm.getByLabel('Invoice number').fill(ref);
    await pm.getByLabel('Invoice date').fill('2026-12-02');
    await pm.getByLabel('Amount', { exact: true }).fill(amount);
    await pm.getByRole('button', { name: 'Record invoice' }).click();
    await expect(pm.getByText(new RegExp(`^${ref} ·`))).toBeVisible();
    if (ref === 'INV-E2E-1') {
      await pm.getByRole('button', { name: 'Check against the approved quote' }).click();
      await pm.getByLabel('Payment request (DingTalk OA)').fill('OA-PAY-E2E-1');
      await pm.getByRole('button', { name: 'Record payment request' }).click();
      await expect(
        pm.getByText(/^Payment requested · Payment request \(DingTalk OA\): OA-PAY-E2E-1/),
      ).toBeVisible();
    }
  }
  await pm.getByRole('button', { name: 'Check against the approved quote' }).click();
  await expect(
    pm.getByText(/^Not checked: .*invoiced 400\.00 EUR against the approved 320\.00 EUR \(\+25\.00 %/),
  ).toBeVisible();
  await pm.getByLabel('Dispute note').fill('Above the approved quote');
  await pm.getByRole('button', { name: 'Dispute' }).click();
  await expect(pm.getByText(/^Disputed · Above the approved quote/)).toBeVisible();
  // Vlad, 23 Dec: an AI agent proposes the check of this invoice; the PM reads its number and installer, and accepts.
  const siteId = /\/sites\/([^/]+)/.exec(new URL(pm.url()).pathname)?.[1] ?? '';
  const jobs = (await (await pm.request.get(`/api/sites/${siteId}/installer-jobs`)).json()) as {
    invoices: { id: string; reference: string }[];
  }[];
  const invoiceId = jobs.flatMap((j) => j.invoices).find((v) => v.reference === 'INV-E2E-2')?.id;
  const made = await pm.request.post('/api/agent-tokens', { data: { name: 'E2E invoice agent', days: 1 } });
  const { token } = (await made.json()) as { token: string };
  const call = await pm.request.post('/mcp', {
    headers: { accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, cookie: '' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'work_proposal_create',
        arguments: {
          siteId,
          targetCommand: 'installers.supplierInvoice.check',
          input: { invoiceId, outcome: 'disputed', note: 'The installer sends a new invoice' },
          source: { kind: 'mail', ref: '<e2e-invoice@example.com>', label: 'Installer mail' },
        },
      },
    },
  });
  expect(((await call.json()) as { result?: { isError?: boolean } }).result?.isError).not.toBe(true);
  await pm.reload();
  const proposals = pm.getByRole('region', { name: /^AI proposals to decide/ });
  await expect(proposals).toContainText('INV-E2E-2, Installer Company 02, 400.00 EUR');
  await pm.screenshot({ path: 'test-results/invoice-proposal-en.png', fullPage: true });
  await proposals.getByRole('button', { name: /^Accept: Check of an installer invoice/ }).click();
  await expect(pm.getByText(/^Disputed · The installer sends a new invoice/)).toBeVisible();
  // I2: an extra day billed outside the quote waits for a director; a PM may not decide it.
  const changes = pm.getByRole('region', { name: 'Changes outside the quote' });
  await changes.getByText('Record a change').click();
  await changes.getByLabel('Installer', { exact: true }).selectOption({ label: 'Installer Company 01' });
  await changes.getByLabel('What is billed').fill('One more day on site');
  await changes.getByLabel('What caused it').fill('The store opened late');
  await changes.getByLabel('Amount').fill('150.00');
  await changes.getByLabel('Date').fill('2026-12-02');
  await changes.getByRole('button', { name: 'Save change' }).click();
  await expect(changes.getByRole('listitem')).toContainText('Waits for a decision');
  await changes.getByLabel('Who pays').selectOption({ label: 'The client' });
  await changes.getByLabel('Decision note').fill('Message 0002');
  await changes.getByRole('button', { name: 'Approve' }).click();
  await expect(changes.getByText(/^Your role may not do this/)).toBeVisible();
  await pm.screenshot({ path: 'test-results/installers-en.png', fullPage: true });
  await pm
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Commercial' })
    .click();
  await pm.getByRole('button', { name: 'Archive: PO-E2E-1' }).click();
  await expect(row).toBeHidden();
});

test('a PM builds the installation plan and edits it; history shows who and what changed (P1, D-43, D-60)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.proposal.e2e@example.com', 'Person 16', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await pm
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Devices and network' })
    .click();
  const block = pm.getByRole('region', { name: 'Installation plan' });
  await expect(block.getByText('No installation plan recorded yet.')).toBeVisible();
  await block.getByRole('button', { name: 'Build the installation plan' }).click();
  await block.getByLabel('Proposal reference').fill('PRO-E2E-1');
  await block.getByLabel('Sensor G6, white').fill('6');
  await block.getByLabel('C-Box').fill('1');
  await block.getByLabel('Pole 20–40 cm').fill('2');
  await block.getByLabel('Round mount for poles').fill('2');
  await block.getByRole('button', { name: 'Save plan' }).click();
  await expect(
    block.getByText(
      /^Version 1 · PRO-E2E-1 · saved .* by Person 16 · 6 sensors \(C-Box and accessories not counted\)$/,
    ),
  ).toBeVisible();
  // An edit starts from the active version.
  await block.getByRole('button', { name: 'Edit the installation plan' }).click();
  await expect(block.getByLabel('Sensor G6, white')).toHaveValue('6');
  await block.getByLabel('Sensor G6, white').fill('8');
  await block.getByLabel('Bracket, black').fill('2');
  await block.getByRole('button', { name: 'Save plan' }).click();
  await expect(block.getByText(/^Version 2 · PRO-E2E-1 · saved .* by Person 16 · 8 sensors/)).toBeVisible();
  await expect(
    block.getByText(
      /^Version 2 · PRO-E2E-1 · .* · Person 16 — Changed: Sensor G6, white 6 → 8, Bracket, black 0 → 2$/,
    ),
  ).toBeVisible();
  await expect(block.getByText(/^Version 1 · PRO-E2E-1 · .* · Person 16 — First version\.$/)).toBeVisible();
  await pm.screenshot({ path: 'test-results/proposal-en.png', fullPage: true });
  // D-60 §5: the overview shows the plan's sensor count and links to Technical.
  await pm.getByRole('link', { name: 'Overview', exact: true }).click();
  await expect(
    pm.getByRole('region', { name: 'Devices' }).getByRole('listitem').filter({ hasText: 'Sensors planned' }),
  ).toContainText('8');
  await pm.getByRole('link', { name: 'Devices and network', exact: true }).click();
  await pm.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(pm.getByRole('region', { name: '安装方案' })).toBeVisible();
});

test('a file states another number of sensors: both values show, a PM confirms one with a reason (R49, D-85)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.values.e2e@example.com', 'Person 77', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  const card = pm.getByRole('region', { name: 'Values to check' });
  await card.getByRole('button', { name: 'Another source says…' }).click();
  await card.getByLabel('What it is about').selectOption({ label: 'Sensors' });
  await card.getByLabel('Number of sensors').fill('77');
  await card.getByLabel('Where it is stated').selectOption({ label: 'File or drawing' });
  await card.getByLabel(/^Which one/).fill('Layout v3');
  await card.getByLabel('Dated').fill('2026-10-01');
  await card.getByRole('button', { name: 'Save what it says' }).click();
  await expect(card.getByText(/Layout v3/)).toBeVisible();
  await pm.screenshot({ path: 'test-results/values-to-check-en.png', fullPage: true });
  await card.getByRole('radio', { name: /^77/ }).check();
  await card.getByLabel('Why this one is right').fill('Counted on the drawing');
  await card.getByRole('button', { name: 'Confirm 77' }).click();
  await expect(card.getByText(/77 is confirmed, OCS still uses 8/)).toBeVisible();
  // A store without a value: the same waits under Decisions and is confirmed from there, with the reason.
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).click();
  await card.getByRole('button', { name: 'Another source says…' }).click();
  await card.getByLabel('What it is about').selectOption({ label: 'Sensors' });
  await card.getByLabel('Number of sensors').fill('3');
  await card.getByLabel('Where it is stated').selectOption({ label: 'File or drawing' });
  await card.getByLabel(/^Which one/).fill('Store list, row 2');
  await card.getByLabel('Dated').fill('2026-10-01');
  await card.getByRole('button', { name: 'Save what it says' }).click();
  await expect(card.getByText(/Store list, row 2/)).toBeVisible();
  await pm.goto('/proposals?tab=records');
  const line = pm.getByRole('listitem').filter({ hasText: 'Sensors: No value yet → 3' });
  await line.getByRole('button', { name: /^Confirm: Sensors/ }).click();
  const batch = pm.getByRole('region', { name: 'Selected' });
  await expect(batch.getByRole('button', { name: 'Confirm selected' })).toBeDisabled();
  await batch.getByLabel('Why this one is right').fill('Same as the order');
  await batch.getByLabel('Sensor model for the plan').selectOption({ label: 'Sensor G6, white' });
  await pm.screenshot({ path: 'test-results/values-in-decisions-en.png', fullPage: true });
  await batch.getByRole('button', { name: 'Confirm selected' }).click();
  await expect(line).toBeHidden();
  await pm.goto('/proposals?tab=decided');
  await expect(pm.getByRole('row').filter({ hasText: 'Sensors: 3' })).toContainText('Same as the order');
});

test('a batch PO for hardware covers a second store; that store shows it; the PM takes it off (P3, D-44, D-45)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.batch.e2e@example.com', 'Person 17', ['pm']);
  const commercialOf = async (projectId: string) => {
    await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
    await pm.getByRole('link', { name: projectId }).click();
    await pm
      .getByRole('navigation', { name: 'Project sections' })
      .getByRole('link', { name: 'Commercial' })
      .click();
  };
  await commercialOf('CLIENTA-ES-MAD-001');
  await pm.getByRole('button', { name: 'Add a record' }).click();
  await pm.getByLabel('Part of the work').selectOption('hardware');
  await pm.getByLabel('Number').fill('PO-BATCH-E2E');
  await pm.getByLabel('Date').fill('2026-11-25');
  await pm.getByRole('button', { name: 'Save record' }).click();
  await expect(pm.getByRole('row', { name: /^Client PO \(hardware\) PO-BATCH-E2E Received/ })).toBeVisible();
  await pm.getByRole('button', { name: 'Cover another store' }).click();
  await pm.getByLabel('PO or invoice').selectOption({ label: 'Client PO PO-BATCH-E2E' });
  const store = pm.getByLabel('Store (same client and country)');
  const option = await store
    .getByRole('option', { name: /^CLIENTA-ES-MAD-002 · Site \d{3}$/ })
    .getAttribute('value');
  await store.selectOption(option ?? '');
  await pm.getByRole('button', { name: 'Add store' }).click();
  const batch = pm.getByRole('row', { name: /PO-BATCH-E2E/ });
  await expect(batch).toContainText('CLIENTA-ES-MAD-002');
  await pm.screenshot({ path: 'test-results/commercial-batch-en.png', fullPage: true });
  await commercialOf('CLIENTA-ES-MAD-002');
  await expect(pm.getByRole('row', { name: /PO-BATCH-E2E/ })).toContainText(
    'Covers this store; entered on CLIENTA-ES-MAD-001',
  );
  await commercialOf('CLIENTA-ES-MAD-001');
  // No reason field until the PM chooses to take the store off; then an empty reason is refused.
  await expect(pm.getByLabel('Why take CLIENTA-ES-MAD-002 off (e.g. on hold)')).toBeHidden();
  await pm.getByRole('button', { name: 'Take off: CLIENTA-ES-MAD-002' }).click();
  await pm.getByRole('button', { name: 'Take off: CLIENTA-ES-MAD-002' }).click();
  await expect(pm.getByText('Type why the store is taken off.')).toBeVisible();
  await pm.getByLabel('Why take CLIENTA-ES-MAD-002 off (e.g. on hold)').fill('Store on hold');
  await pm.getByRole('button', { name: 'Take off: CLIENTA-ES-MAD-002' }).click();
  await expect(pm.getByRole('row', { name: /PO-BATCH-E2E/ })).not.toContainText('CLIENTA-ES-MAD-002');

  // Vlad, 23 Dec: an AI agent proposes the same store; it is linked once the PM accepts.
  const siteId = /\/sites\/([^/]+)/.exec(new URL(pm.url()).pathname)?.[1] ?? '';
  const records = (await (await pm.request.get(`/api/sites/${siteId}/commercial`)).json()) as {
    id: string;
    reference: string | null;
  }[];
  const recordId = records.find((r) => r.reference === 'PO-BATCH-E2E')?.id;
  const made = await pm.request.post('/api/agent-tokens', { data: { name: 'E2E link agent', days: 1 } });
  const { token } = (await made.json()) as { token: string };
  const call = await pm.request.post('/mcp', {
    headers: { accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, cookie: '' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'work_proposal_create',
        arguments: {
          siteId,
          targetCommand: 'commercial.record.linkSites',
          input: { recordId, siteIds: [option] },
          source: { kind: 'mail', ref: '<e2e-link@example.com>', label: 'Client A PO mail' },
        },
      },
    },
  });
  expect(((await call.json()) as { result?: { isError?: boolean } }).result?.isError).not.toBe(true);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decisions' }).click();
  const inbox = pm.getByRole('group', { name: 'AI proposals' });
  await inbox
    .getByRole('button', { name: /Link stores to a commercial record/ })
    .first()
    .click();
  await expect(inbox.getByText('Client PO PO-BATCH-E2E').first()).toBeVisible();
  await expect(inbox.getByText(/CLIENTA-ES-MAD-002/).first()).toBeVisible();
  await pm.screenshot({ path: 'test-results/link-proposal-en.png', fullPage: true });
  await inbox.getByRole('button', { name: /^Accept: Link stores/ }).click();
  await commercialOf('CLIENTA-ES-MAD-001');
  await expect(async () => {
    await pm.reload();
    await expect(pm.getByRole('row', { name: /PO-BATCH-E2E/ })).toContainText('CLIENTA-ES-MAD-002', {
      timeout: 1000,
    });
  }).toPass({ timeout: 20_000 });
});

test('a PM attaches a file on the Files tab and puts it in the DingTalk folder (D-46)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.files.e2e@example.com', 'Person 14', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await pm.getByRole('navigation', { name: 'Project sections' }).getByRole('link', { name: 'Files' }).click();
  await expect(pm.getByRole('heading', { level: 2, name: 'Files' })).toBeVisible();
  await pm.getByRole('button', { name: 'Add a file' }).click();
  await pm.getByLabel('Folder (SOP-DEL-02)').selectOption('01');
  await pm.getByLabel('File', { exact: true }).setInputFiles({
    name: 'PO-E2E.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await pm.getByRole('button', { name: 'Attach file' }).click();
  const row = pm.getByRole('row', { name: /PO-E2E\.pdf/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Put in folder' }).click();
  await expect(row).toContainText('Uploading');
  await pm.screenshot({ path: 'test-results/files-en.png', fullPage: true });
});

test('Projects is the programme tracker: projects by country with stage, dates and gates; CSV export (E11 AC3)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.tracker.e2e@example.com', 'Person 13', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await expect(pm.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  const group = (name: string) => pm.getByRole('button', { name: new RegExp(`^${name} \\d+ in all`) });
  await expect(group('Spain')).toBeVisible();
  await expect(group('Portugal')).toBeVisible();
  for (const col of ['Project ID', 'Planned installation', 'Gates', 'Next step'])
    await expect(pm.getByRole('columnheader', { name: col }).first()).toBeVisible();
  await expect(pm.getByRole('link', { name: 'CLIENTC-PT-LIS-003' })).toBeVisible();
  // Filters: one client, then one country.
  // Only the tracker is fetched again; the client list and commercial data load once (review of #142).
  const refetched: string[] = [];
  pm.on('request', (r) => {
    const p = new URL(r.url()).pathname;
    if (p === '/api/clients' || p === '/api/commercial') refetched.push(p);
  });
  await pm.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await expect(pm.getByRole('link', { name: 'CLIENTC-PT-LIS-003' })).toBeHidden();
  await expect(pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' })).toBeVisible();
  await pm.getByLabel('Country').selectOption('ES'); // a select of the client's countries (review of #133)
  await expect(group('Spain')).toBeVisible();
  await expect(group('Portugal')).toBeHidden();
  // A country folds; a click on the head sorts.
  await group('Spain').click();
  await expect(pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' })).toBeHidden();
  await group('Spain').click();
  await pm.getByRole('button', { name: 'Project ID', exact: true }).click();
  await expect(pm.getByRole('columnheader', { name: 'Project ID' })).toHaveAttribute(
    'aria-sort',
    'ascending',
  );
  expect(refetched).toEqual([]);
  await pm.screenshot({ path: 'test-results/projects-en.png', fullPage: true });
  // Export → What you see: Client A in ES only. The menu closes after each choice, and on Escape.
  const openExport = () => pm.locator('summary', { hasText: 'Export' }).click();
  await openExport();
  await pm.screenshot({ path: 'test-results/projects-export.png' });
  await pm.keyboard.press('Escape');
  await expect(pm.getByRole('button', { name: 'What you see (CSV)' })).toBeHidden();
  await openExport();
  const [download] = await Promise.all([
    pm.waitForEvent('download'),
    pm.getByRole('button', { name: 'What you see (CSV)' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^programme-tracker-ES-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await readFile(await download.path(), 'utf8');
  expect(csv.split('\r\n')[0]).toContain('"Project ID","Site","Country"');
  expect(csv).toContain('"CLIENTA-ES-MAD-001"');
  expect(csv).not.toContain('CLIENTC-');
  // The full tracker comes from the API with the configured columns (key dates, gates), same filters.
  await openExport();
  const [full] = await Promise.all([
    pm.waitForEvent('download'),
    pm.getByRole('link', { name: 'Download full tracker (CSV)' }).click(),
  ]);
  expect(full.suggestedFilename()).toMatch(/^programme-tracker-ES-\d{4}-\d{2}-\d{2}\.csv$/);
  const fullCsv = await readFile(await full.path(), 'utf8');
  expect(fullCsv.split('\r\n')[0]).toContain('"cardReceived","readinessConfirmed","plannedInstallation"');
  expect(fullCsv).toContain('"CLIENTA-ES-MAD-001"');
  expect(fullCsv).not.toContain('CLIENTC-');
  // The same full tracker as XLSX (same columns and filters).
  await openExport();
  const [xlsx] = await Promise.all([
    pm.waitForEvent('download'),
    pm.getByRole('link', { name: 'Download full tracker (XLSX)' }).click(),
  ]);
  expect(xlsx.suggestedFilename()).toMatch(/^programme-tracker-ES-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const strings = readXlsxParts(await readFile(await xlsx.path())).get('xl/sharedStrings.xml') ?? '';
  expect(strings).toContain('<t>cardReceived</t>');
  expect(strings).toContain('<t>CLIENTA-ES-MAD-001</t>');
  expect(strings).not.toContain('CLIENTC-');
  // UX audit, step 1: view and filters are in the address; a store and Back return to the same rows.
  const views = pm.getByRole('navigation', { name: 'Views' });
  // What a store lacks is one filter: the views stay on one line (visual audit, 26 Dec).
  const missing = pm.getByLabel('What is missing', { exact: true });
  await missing.selectOption('noPm');
  await expect(pm).toHaveURL(/client=.*country=ES.*view=noPm/);
  await pm.reload();
  await expect(pm.getByLabel('Country')).toHaveValue('ES');
  await expect(missing).toHaveValue('noPm');
  await views.getByRole('link', { name: /^All \d/ }).click();
  // Each Project ID opens the project (Overview), as the Sites list did (interface revision, 21 Dec).
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await expect(pm).toHaveURL(/\/overview$/);
  await pm.goBack();
  await expect(pm.getByLabel('Country')).toHaveValue('ES');
  await pm.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(pm.getByRole('heading', { level: 1, name: '项目' })).toBeVisible();
  await pm.screenshot({ path: 'test-results/projects-zh.png', fullPage: true });
});

test('Weekly report: what changed this week for one client — projects and commercial records (E11 AC1)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.weekly.e2e@example.com', 'Person 14', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports' }).click();
  await pm.getByRole('navigation', { name: 'Reports' }).getByRole('link', { name: 'Weekly report' }).click();
  await expect(pm.getByRole('heading', { level: 1, name: 'Weekly report' })).toBeVisible();
  await pm.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  // This week, earlier tests recorded steps and a planned date on MAD-002 and added and archived a PO on MAD-001.
  const projects = pm.getByRole('region', { name: 'Projects' });
  // Their days are of earlier weeks and were typed in now: counted, and listed when asked for.
  await expect(projects.getByText('No project changed this week.')).toBeVisible();
  await projects.getByRole('button', { name: 'Show them' }).click();
  await expect(projects.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).first()).toBeVisible();
  await expect(projects.getByRole('row', { name: /^Date set or moved 1 .*Tue 15 Dec/ })).toBeVisible();
  await expect(pm.getByRole('heading', { name: /^\d+ of \d+ stores are installed/ })).toBeVisible();
  const commercial = pm.getByRole('region', { name: 'Commercial' });
  await expect(commercial.getByRole('row', { name: /Added .*PO-E2E-1/ })).toBeVisible();
  await expect(commercial.getByRole('row', { name: /Archived .*PO-E2E-1/ })).toBeVisible();
  await expect(pm.getByRole('region', { name: 'Open cases' })).toBeVisible();
  await expect(pm.getByText(/^CLIENTA — Client A · week Mon \d+ \w{3} – Sun \d+ \w{3}$/)).toBeVisible();
  await expect(pm.getByRole('button', { name: 'Print / save as PDF' })).toBeVisible();
  await pm.screenshot({ path: 'test-results/weekly-report-en.png', fullPage: true });
  // Print / PDF layout: the menu and the pickers are left off the page; the report stays.
  await pm.emulateMedia({ media: 'print' });
  await expect(pm.getByRole('navigation', { name: 'Main' })).toBeHidden();
  await expect(pm.getByRole('navigation', { name: 'Reports', exact: true })).toBeHidden();
  await expect(pm.getByLabel('Client')).toBeHidden();
  await expect(projects.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).first()).toBeVisible();
  await pm.screenshot({ path: 'test-results/weekly-report-print.png', fullPage: true });
  await pm.emulateMedia({ media: 'screen' });
  await pm.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(pm.getByRole('heading', { level: 1, name: '周报' })).toBeVisible();
});

test('an admin links a staff member to DingTalk for work notices, then unlinks (E9 AC1)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'DingTalk' }).click();
  const card = page.getByRole('region', { name: 'DingTalk work notices' });
  await card.getByLabel('DingTalk user id of Person 01').fill('staff01');
  await card
    .getByRole('row', { name: /Person 01/ })
    .getByRole('button', { name: 'Save' })
    .click();
  await expect(card.getByText('Saved.')).toBeVisible();
  await expect(
    card.getByRole('row', { name: /Person 01/ }).getByRole('button', { name: 'Unlink' }),
  ).toBeVisible();
  await card
    .getByRole('row', { name: /Person 01/ })
    .getByRole('button', { name: 'Unlink' })
    .click();
  await expect(card.getByText('Saved.')).toBeVisible();
  await page.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(page.getByRole('region', { name: '钉钉工作通知' })).toBeVisible();
  await page.getByRole('button', { name: '切换为英文' }).click();
});

test('Quotation settings: a director sets a client’s settings for a country (E15 AC1, D-40)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.quote.e2e@example.com', 'Person 15', ['director']);
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Admin' }).click();
  await director.getByRole('tab', { name: 'Quotation settings' }).click();
  await director.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await expect(director.getByText('No settings yet.')).toBeVisible();
  // Settings for Spain: names only (no account numbers in tests).
  await director.getByRole('button', { name: 'Set up a country' }).click();
  await director.getByLabel('Country', { exact: true }).fill('ES');
  await director.getByLabel('Currency', { exact: true }).fill('EUR');
  await director.getByLabel('Hourly rate (net)', { exact: true }).fill('120.00');
  await director.getByLabel('Tax', { exact: true }).selectOption('reverse_charge');
  await director.getByLabel('Seller — name', { exact: true }).fill('Vionvision Entity A');
  await director.getByLabel('Buyer — name', { exact: true }).fill('Client A');
  await director.getByLabel('Bank — beneficiary', { exact: true }).fill('Vionvision Entity A');
  await director.getByLabel('Terms (one per line)', { exact: true }).fill('Prices are net.\nDelivery DDP.');
  await director.getByLabel('Number prefix', { exact: true }).fill('QA');
  await director.getByRole('button', { name: 'Save settings' }).click();
  await expect(director.getByRole('row', { name: /^Spain EUR 120\.00 Reverse charge QA/ })).toBeVisible();
  // D-63: the time standard is client data — Edit starts from the saved settings; only the changed value is typed.
  await expect(director.getByRole('row', { name: /full 2 h\/sensor/ })).toBeVisible();
  await director.getByRole('button', { name: 'Edit: Spain' }).click();
  await expect(director.getByLabel('Number prefix', { exact: true })).toHaveValue('QA');
  await director.getByLabel('Hours per sensor, full installation', { exact: true }).fill('1.5');
  await director.getByRole('button', { name: 'Save settings' }).click();
  await expect(
    director.getByRole('row', { name: /^Spain EUR 120\.00 Reverse charge QA.*full 1\.5 h\/sensor/ }),
  ).toBeVisible();
  // A model price, then a corrected one: the new price replaces it.
  const prices = director.getByRole('region', { name: 'Model prices' });
  await expect(prices.getByText('No prices yet.')).toBeVisible();
  await prices.getByRole('button', { name: 'Add a price' }).click();
  await prices.getByLabel('Model').fill('G6');
  await prices.getByLabel('Unit price (net)').fill('310.00');
  await prices.getByLabel('Price currency').fill('EUR');
  await prices.getByRole('button', { name: 'Save price' }).click();
  await expect(prices.getByRole('row', { name: /^G6 310\.00 EUR/ })).toBeVisible();
  await prices.getByRole('button', { name: 'Add a price' }).click();
  await prices.getByLabel('Model').fill('G6');
  await prices.getByLabel('Unit price (net)').fill('305.00');
  await prices.getByLabel('Price currency').fill('EUR');
  await prices.getByRole('button', { name: 'Save price' }).click();
  await expect(prices.getByRole('row', { name: /^G6 305\.00 EUR/ })).toBeVisible();
  await expect(prices.getByRole('row', { name: /^G6 310\.00 EUR/ })).toBeHidden();
  await director.screenshot({ path: 'test-results/quotation-settings-en.png', fullPage: true });
  // E15 AC2–AC4: draft for the store with a plan (8 × G6, 1 CBox); the refusal names the missing price.
  const fillDraft = async () => {
    await director.goto('/client-quotations');
    await director.getByRole('button', { name: 'New quotation' }).click();
    await director.getByLabel('Title on the quotation').fill('Rollout batch E2E');
    await director.getByLabel('Issue date').fill('2026-12-01');
    await director.getByRole('checkbox', { name: /^CLIENTA-ES-MAD-001/ }).check();
    await director.getByRole('button', { name: 'Create draft for 1 stores' }).click();
  };
  await fillDraft();
  await expect(director.getByText(/No draft was created\. price of CBox in EUR/)).toBeVisible();
  await director.goto('/admin');
  await director.getByRole('tab', { name: 'Quotation settings' }).click();
  await director.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await prices.getByRole('button', { name: 'Add a price' }).click();
  await prices.getByLabel('Model').fill('CBox');
  await prices.getByLabel('Unit price (net)').fill('90.00');
  await prices.getByLabel('Price currency').fill('EUR');
  await prices.getByRole('button', { name: 'Save price' }).click();
  await expect(prices.getByRole('row', { name: /^CBox 90\.00 EUR/ })).toBeVisible();
  // A wrong draft is archived with a reason and leaves the list.
  await fillDraft();
  await director.getByRole('button', { name: 'Archive the draft' }).click();
  await director.getByLabel('Why it is archived').fill('Wrong issue date');
  await director.screenshot({ path: 'test-results/client-quotation-archive-en.png' });
  await director.getByRole('button', { name: 'Archive it' }).click();
  await expect(director.getByText('No quotation drafted yet.')).toBeVisible();
  await fillDraft();
  // 8 × 305 + 90 + (1.5 × 8 + 2) h × 120 = 4210.
  const doc = director.getByRole('article', { name: 'Commercial quotation' });
  await expect(doc.getByRole('row', { name: 'Total 4210.00 EUR' })).toBeVisible();
  await expect(doc).toContainText('reverse charge');
  await director.getByRole('button', { name: 'Record as sent' }).click();
  await director.getByRole('button', { name: 'Yes, I sent it' }).click();
  await expect(director.getByText(/Recorded as sent to the client\./)).toBeVisible();
  await director.screenshot({ path: 'test-results/client-quotation-doc-en.png', fullPage: true });
  await director.emulateMedia({ media: 'print' });
  await expect(director.getByText(/Recorded as sent to the client\./)).toBeHidden();
  await director.pdf({ path: 'test-results/client-quotation.pdf', format: 'A4', printBackground: true });
  await director.emulateMedia({ media: null });
  await director.getByRole('link', { name: 'All client quotations' }).click();
  await expect(
    director.getByRole('row', { name: /Rollout batch E2E .*4210\.00 EUR Sent .* Person 15/ }),
  ).toBeVisible();
  await director.screenshot({ path: 'test-results/client-quotations-en.png', fullPage: true });
  await director.goto('/admin');
  await director.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(director.getByRole('tab', { name: '报价设置' })).toBeVisible();
});

test('an AI client signs in as the person with OAuth: login with TOTP, consent, code, token (D-33)', async ({
  browser,
}) => {
  const page = await (await browser.newContext()).newPage();
  const callback = 'http://127.0.0.1:33418/callback';
  const reg = await page.request.post('/api/auth/oauth2/register', {
    data: { client_name: 'Test agent', redirect_uris: [callback], token_endpoint_auth_method: 'none' },
  });
  expect(reg.status()).toBe(201);
  const { client_id: clientId } = (await reg.json()) as { client_id: string };
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  let code = '';
  await page.route(`${callback}**`, async (route) => {
    code = new URL(route.request().url()).searchParams.get('code') ?? '';
    await route.fulfill({ body: 'agent callback' });
  });
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: callback,
    scope: 'openid offline_access',
    state: 'e2e',
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  await page.goto(`/api/auth/oauth2/authorize?${q.toString()}`);
  const ocs = new URL(page.url()).origin;
  // The normal OCS sign-in, with its MFA.
  await page.getByLabel('Email').fill(process.env.OCS_E2E_ADMIN_EMAIL ?? '');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByLabel('Code from your authenticator app').fill(code_());
  await page.getByRole('button', { name: 'Verify' }).click();
  await expect(page.getByRole('heading', { name: 'Allow Test agent to work in OCS for you?' })).toBeVisible();
  await expect(page.getByText(/^It can never send anything to a client/)).toBeVisible();
  // The signed query stays as the server sent it: repeated keys, not a JSON array (7 Dec, pilot consent failed).
  expect(new URL(page.url()).searchParams.getAll('ba_param').length).toBeGreaterThan(1);
  await page.screenshot({ path: 'test-results/oauth-consent-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Allow' }).click();
  await expect.poll(() => code).not.toBe('');
  // The agent's server exchanges the code: no browser, no cookies, no Origin header.
  const agent = (await browser.newContext({ baseURL: ocs })).request;
  const token = await agent.post('/api/auth/oauth2/token', {
    form: {
      grant_type: 'authorization_code',
      code,
      redirect_uri: callback,
      client_id: clientId,
      code_verifier: verifier,
      resource: `${ocs}/mcp`,
    },
  });
  expect(token.status(), await token.text()).toBe(200);
  const body = (await token.json()) as { access_token?: string; refresh_token?: string; token_type?: string };
  expect([typeof body.access_token, typeof body.refresh_token, body.token_type]).toEqual([
    'string',
    'string',
    'Bearer',
  ]);

  // MCP over HTTP: no token → 401 pointing at the protected-resource metadata (how clients find the sign-in).
  const rpc = (method: string, params: Record<string, unknown>, auth?: string) =>
    agent.post('/mcp', {
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        ...(auth ? { authorization: `Bearer ${auth}` } : {}),
      },
      data: { jsonrpc: '2.0', id: 1, method, params },
    });
  const anonymous = await rpc('tools/list', {});
  expect(anonymous.status()).toBe(401);
  expect(anonymous.headers()['www-authenticate']).toContain('/.well-known/oauth-protected-resource');
  const metadata = await agent.get('/.well-known/oauth-protected-resource');
  expect(((await metadata.json()) as { resource: string }).resource).toBe(`${ocs}/mcp`);
  // With the person's token: their tools, and a call that goes through the kernel as them.
  const token_ = body.access_token ?? '';
  const init = await rpc(
    'initialize',
    { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'e2e', version: '1' } },
    token_,
  );
  expect(init.status(), await init.text()).toBe(200);
  const tools = await rpc('tools/list', {}, token_);
  const names = ((await tools.json()) as { result: { tools: { name: string }[] } }).result.tools.map(
    (x) => x.name,
  );
  expect(names).toContain('org_site_list');
  const sites = await rpc('tools/call', { name: 'org_site_list', arguments: {} }, token_);
  const text =
    ((await sites.json()) as { result: { content: { text: string }[] } }).result.content[0]?.text ?? '';
  expect(text).toContain('CLIENTA-ES-MAD-001');

  // The same operations over REST + OpenAPI, for AI platforms without MCP.
  const spec = (await (await agent.get('/api/v1/openapi.json')).json()) as {
    paths: Record<string, unknown>;
    components: { securitySchemes: { ocs: { flows: { authorizationCode: { tokenUrl: string } } } } };
  };
  expect(Object.keys(spec.paths)).toContain('/org.site.list');
  expect(spec.components.securitySchemes.ocs.flows.authorizationCode.tokenUrl).toBe(
    `${ocs}/api/auth/oauth2/token`,
  );
  expect((await agent.post('/api/v1/org.site.list', { data: {} })).status()).toBe(401);
  const viaRest = await agent.post('/api/v1/org.site.list', {
    data: {},
    headers: { authorization: `Bearer ${token_}` },
  });
  expect(viaRest.status()).toBe(200);
  expect(await viaRest.text()).toContain('CLIENTA-ES-MAD-001');

  // The person disconnects the agent: listed under AI agents, Disconnect, and its token stops working at once.
  await page.goto('/agents');
  await expect(page.getByRole('row', { name: /^Test agent/ })).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect: Test agent' }).click();
  await expect(page.getByText('No AI agent is connected.')).toBeVisible();
  expect((await rpc('tools/list', {}, token_)).status()).toBe(401);
  const restAfter = await agent.post('/api/v1/org.site.list', {
    data: {},
    headers: { authorization: `Bearer ${token_}` },
  });
  expect(restAfter.status()).toBe(401);
});

test('Connect an agent: the OCS address and snippets; a personal token shown once, works on /mcp, revoked (D-61)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.goto('/agents');
  await expect(page.getByRole('heading', { name: 'Connect an agent' })).toBeVisible();
  const origin = new URL(page.url()).origin;
  await expect(page.getByLabel('OCS MCP address')).toHaveText(`${origin}/mcp`);
  await page.getByText('Claude Code', { exact: true }).click();
  await expect(page.getByText(`claude mcp add --transport http ocs ${origin}/mcp`)).toBeVisible();

  await page.getByLabel('Name').fill('E2E bot');
  await page.getByRole('button', { name: 'Create token' }).click();
  await expect(page.getByText('Copy the token now. It is shown only once.')).toBeVisible();
  const token = (await page.getByLabel('Token', { exact: true }).textContent()) ?? '';
  expect(token).toMatch(/^ocs_pat_/);
  await expect(page.getByLabel('Ready config for the agent (mcpServers):')).toContainText('mcp-remote');
  const rpc = () =>
    page.request.post('/mcp', {
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
        cookie: '',
      },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} },
    });
  expect((await rpc()).status()).toBe(200);
  await page.getByRole('button', { name: 'Revoke: E2E bot' }).click();
  await expect(page.getByText('Revoked or expired')).toBeVisible();
  expect((await rpc()).status()).toBe(401);
});

test('Admin: an admin grants themselves a role and takes it back; the last admin keeps admin (Vlad, 8 Dec)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.goto('/admin');
  const users = page.getByRole('region', { name: 'Users and roles' });
  const me = users.getByRole('row').filter({ hasText: process.env.OCS_E2E_ADMIN_EMAIL ?? '' });
  await me.getByRole('button', { name: /^Change/ }).click();
  const form = users.getByRole('complementary');
  await form.getByRole('checkbox', { name: 'Delivery Director' }).check();
  await form.getByRole('button', { name: /^Save roles/ }).click();
  await expect(me).toContainText('Delivery Director');
  await expect(form.getByRole('button', { name: /^Save roles/ })).toBeDisabled();
  await form.getByRole('checkbox', { name: 'Delivery Director' }).uncheck();
  await form.getByRole('button', { name: /^Save roles/ }).click();
  await expect(form.getByRole('button', { name: /^Save roles/ })).toBeDisabled();
  await form.getByRole('checkbox', { name: 'Admin', exact: true }).uncheck();
  await form.getByRole('checkbox', { name: 'Project manager' }).check();
  await form.getByRole('button', { name: /^Save roles/ }).click();
  await expect(users.getByText(/^Could not save the roles/)).toBeVisible();
});

/** Screens built with `pnpm gen:screen` — each must open for a signed-in user and show its title. */
const SCREENS: { path: string; heading: string }[] = [
  { path: '/portfolio', heading: 'Projects' },
  { path: '/actions', heading: 'Today' },
  { path: '/sites', heading: 'Projects' },
  { path: '/admin', heading: 'Admin' },
  { path: '/intake-register', heading: 'Intake Register' },
  { path: '/agents', heading: 'AI agents' },
  { path: '/commercial', heading: 'Commercial' },
  { path: '/projects', heading: 'Projects' },
  { path: '/installation-schedule', heading: 'Installation schedule' },
  { path: '/weekly-report', heading: 'Weekly report' },
  { path: '/client-quotations', heading: 'Client quotations' },
  { path: '/country-compliance', heading: 'DPIA / LPA by country' },
  { path: '/quotation-settings', heading: 'Admin' },
  { path: '/cases', heading: 'Cases' },
  { path: '/live-changes', heading: 'Changes to live devices' },
  { path: '/team-figures', heading: 'Team figures' },
  { path: '/knowledge', heading: 'Knowledge' },
  { path: '/capabilities', heading: 'What our devices can do' },
  { path: '/shipments', heading: 'Shipments' },
  { path: '/device-check', heading: 'Device check' },
  { path: '/installers', heading: 'Installers' },
  { path: '/installer-stock', heading: 'Installers' },
  { path: '/blockers', heading: 'Blockers' },
  { path: '/proposals', heading: 'Decisions' },
  { path: '/client-overview', heading: 'Client overview' },
  { path: '/company-feed', heading: 'Company feed' },
  // gen:screens
];

test('DPIA / LPA by country: a director sets a client to per country and records a country DPIA (P4, D-45)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.dpia.e2e@example.com', 'Person 18', ['director']);
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Commercial' }).click();
  await director.getByRole('link', { name: 'DPIA / LPA by country' }).click();
  await expect(director.getByRole('heading', { level: 1, name: 'DPIA / LPA by country' })).toBeVisible();
  await director.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  const scope = director.getByLabel('This client agrees DPIA and LPA');
  await expect(scope).toHaveValue('site');
  await scope.selectOption('country');
  await director.getByRole('button', { name: 'Change' }).click();
  await expect(
    director.getByText('Every store of Client A will agree DPIA and LPA per country (R40). Continue?'),
  ).toBeVisible();
  await director.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(director.getByText('Saved.')).toBeVisible();
  await expect(scope).toHaveValue('country');
  await expect(director.getByText('No country DPIA or LPA recorded yet.')).toBeVisible();
  await director.getByRole('button', { name: 'Record a country DPIA or LPA' }).click();
  await director.getByLabel('Country', { exact: true }).fill('ES');
  await director.getByLabel('Status', { exact: true }).selectOption('approved');
  await director.getByLabel('Reference', { exact: true }).fill('DPIA-ES-E2E');
  await director.getByLabel('Date', { exact: true }).fill('2026-11-20');
  await director.getByRole('button', { name: 'Save record' }).click();
  await expect(
    director.getByRole('row', { name: /^Spain DPIA Approved DPIA-ES-E2E Fri 20 Nov( 2026)? Yes$/ }),
  ).toBeVisible();
  await director.screenshot({ path: 'test-results/country-compliance-en.png', fullPage: true });
  // Back to per store, as the other tests expect.
  await scope.selectOption('site');
  await director.getByRole('button', { name: 'Change' }).click();
  await director.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(director.getByRole('button', { name: 'Change' })).toBeHidden();
  await expect(scope).toHaveValue('site');
  await director.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(director.getByRole('heading', { level: 1, name: '各国 DPIA / LPA' })).toBeVisible();
});

test('a PM opens a case on the form, comments as a team, opens it to the client and publishes the reply (E6, D-53)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.cases.e2e@example.com', 'Person 19', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Cases' }).click();
  await pm.getByRole('button', { name: 'Open a case' }).click();
  const form = pm.getByRole('complementary', { name: 'Open a case' });
  await form.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await form.getByLabel('Accountable owner').selectOption({ label: 'Person 19' });
  await form.getByLabel('Internal title').fill('Gate 3 undercounts (e2e)');
  await form.getByLabel('Device serial numbers (one per line)').fill('SN0000001');
  await form.getByRole('button', { name: 'Open case' }).click();
  await expect(form.getByText('Saved.')).toBeVisible();
  const row = pm.getByRole('row', { name: /Gate 3 undercounts \(e2e\)/ });
  await row.getByRole('link').click();
  const card = pm.getByRole('complementary', { name: 'Gate 3 undercounts (e2e)' });
  await card.getByLabel('Write as team').selectOption('algorithms');
  await card.getByLabel('Comment').fill('Fix planned for next week.');
  await card.getByRole('button', { name: 'Add comment' }).click();
  const thread = card.getByRole('list', { name: 'Thread' });
  await expect(thread.getByText('Fix planned for next week.')).toBeVisible();
  await expect(thread.getByRole('button', { name: 'Publish to the client' })).toBeHidden();
  // E6 AC2, AC6: R&D gets a task once the case says enough; the case ETA follows it.
  const tasks = card.getByRole('region', { name: 'Team tasks' });
  await tasks.getByText('Add a task').click();
  await expect(tasks.getByText(/^R&D needs first: .*the time window, evidence/)).toBeVisible();
  await tasks.getByText('Facts for R&D', { exact: true }).click();
  await tasks.getByLabel('Add device SNs').fill('SN-E2E-0001');
  await tasks.getByLabel('Firmware version').fill('3.2.1');
  await tasks.getByLabel('Seen from (your time)').fill('2026-11-20T08:00');
  await tasks.getByLabel('Seen until (your time)').fill('2026-11-21T20:00');
  await tasks.getByLabel('Evidence: what shows it').fill('Counts 30 % below the week before');
  const store = tasks.getByLabel('Store of the problem');
  if (await store.isVisible()) await store.selectOption({ index: 1 });
  await tasks.getByRole('button', { name: 'Save facts' }).click();
  await expect(tasks.getByText(/^R&D needs first/)).toBeHidden();
  await tasks.getByLabel('For the team').selectOption('ALG');
  await tasks.getByLabel('What to do').fill('Replay the video of the entrance');
  await tasks.getByLabel('First ETA').fill('2027-01-15');
  await tasks.getByRole('button', { name: 'Save task', exact: true }).click();
  const task = tasks.getByRole('listitem').filter({ hasText: 'Replay the video of the entrance' });
  await task.getByText(/^Change ALG-/).click();
  await task.getByLabel('Move the task to').selectOption('rejected');
  await task.getByLabel('Why it is rejected').fill('Not an algorithm problem');
  await pm.screenshot({ path: 'test-results/case-tasks-en.png' });
  await task.getByRole('button', { name: 'Save task status' }).click();
  await expect(task.getByText('Rejected', { exact: true })).toBeVisible();
  await card.getByText('Open to the client').first().click();
  await card.getByLabel('Client-facing title').fill('Visitor counts lower than expected');
  await card.getByRole('button', { name: 'Open to the client' }).click();
  await expect(card.getByText('Visitor counts lower than expected')).toBeVisible();
  await thread.getByRole('button', { name: 'Publish to the client' }).click();
  await expect(thread.getByText('Client sees this')).toBeVisible();
  // E7 AC4: the update as an e-mail draft of the person's own; what was published is in it.
  const draft = pm.waitForEvent('download');
  await card.getByRole('link', { name: 'E-mail draft to the client' }).click();
  expect((await draft).suggestedFilename()).toMatch(/^CS-\d{4}\.eml$/);
  // A comment may go to the client at once; the person chooses it, and the box says who will read it (D-69).
  await card.getByRole('button', { name: 'CLIENTA will see it' }).click();
  await card.getByLabel('Comment').fill('Counts are correct from tomorrow.');
  await card.getByRole('button', { name: 'Show to CLIENTA' }).click();
  await expect(thread.getByText('Client sees this')).toHaveCount(2);
  // UX audit, step 0: the case is in the address, moves along its states and closes here.
  await expect(pm).toHaveURL(/\/cases\?case=/);
  const move = async (to: string) => {
    await card.getByLabel('Move to').selectOption({ label: to });
    await card.getByRole('button', { name: 'Save status' }).click();
    await expect(card.locator('header')).toContainText(to);
  };
  for (const s of ['Triaged', 'In progress', 'Fix ready', 'Verifying', 'Resolved']) await move(s);
  await pm.screenshot({ path: 'test-results/cases-en.png', fullPage: true });
  await card.getByLabel('Root cause').fill('Sensor height set wrong');
  await card.getByLabel('Category').fill('Configuration');
  await card.getByLabel('Move to').selectOption({ label: 'Closed' });
  await card.getByRole('button', { name: 'Save status' }).click();
  await expect(row).toBeHidden(); // it left the Open view
  await pm
    .getByRole('navigation', { name: 'Case views' })
    .getByRole('link', { name: /^Closed/ })
    .click();
  await expect(row).toBeVisible();
  await expect(card.locator('header')).toContainText('Closed');
  await card.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(card).toBeHidden();
  await pm.goBack();
  await expect(card).toBeVisible();
  await pm.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(pm.getByRole('heading', { level: 1, name: '案件' })).toBeVisible();
});

test('Projects is never wider than the window, with long names and many gates (visual audit, 23 Dec, item 3)', async ({
  page,
}) => {
  await signInWithPassword(page);
  // The widest rows there are: a director has the checkboxes, and every text is long.
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...((await response.json()) as object), roles: ['admin', 'director'] },
    });
  });
  const names = [
    'Scope',
    'Quotation',
    'Purchase order',
    'Data protection',
    'Site readiness confirmed',
    'Live',
  ];
  const gates = names.map((name, i) => ({
    ...{ key: name, name, doneOn: null },
    status: i < 4 ? 'passed' : i === 4 ? 'current' : 'not_started',
  }));
  await page.route('**/api/programme-tracker?*', async (route) => {
    const response = await route.fetch();
    const rows = (await response.json()) as { projectId: string }[];
    const wide = {
      ...{ name: 'Invented Shopping Centre North, second floor', gates, stage: 'readiness_confirmed' },
      ...{ plannedInstallationDate: '2027-11-24', workingDaysToInstallation: 200, readinessAtRisk: true },
    };
    await route.fulfill({ response, json: rows.map((r) => ({ ...r, ...wide })) });
  });
  await page.goto('/projects');
  await expect(page.getByText('Site readiness confirmed').first()).toBeVisible();
  for (const width of [1000, 1280, 1366, 1440, 1600, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), String(width)).toBe(width);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: 'test-results/projects-wide.png' });
  // Blockers with a long alert (visual audit of 25 Dec): it wraps, and no Project ID or database key is in its words.
  await page.route('**/api/actions*', async (route) => {
    const response = await route.fetch();
    const rows = (await response.json()) as { projectId: string | null }[];
    const title = `CLIENTA-ES-MAD-001: installation 2027-01-05, short ${'2 × CAM-100, '.repeat(18)}1 × POE (R44)`;
    const alert = { title, projectId: 'CLIENTA-ES-MAD-001', source: { kind: 'alert', ref: 'R44:0-1' } };
    await route.fulfill({ response, json: rows.slice(0, 1).map((r) => ({ ...r, ...alert })) });
  });
  await page.goto('/blockers');
  await expect(page.getByText(/^Installation Tue 5 Jan( 2027)?: short of/)).toBeVisible();
  for (const width of [1000, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth), String(width)).toBe(width);
  }
  await page.goto('/actions');
  await expect(page.getByRole('link', { name: 'Source: Rule R44' })).toBeVisible();
  await page.screenshot({ path: 'test-results/blockers-wide.png' });
  // The same alert in three stores is one line, and its button opens the list.
  let rule = 'R50';
  await page.unroute('**/api/actions*');
  await page.route('**/api/actions*', async (route) => {
    const response = await route.fetch();
    const [first] = (await response.json()) as object[];
    const calibrate = {
      projectId: 'CLIENTA-ES-MAD-001',
      source: { kind: 'alert', ref: `${rule}:0-1` },
    };
    await route.fulfill({ response, json: ['1', '2', '3'].map((id) => ({ ...first, ...calibrate, id })) });
  });
  // Work that can start blocks nothing; a real blocker of three stores is one line (visual audit, 26 Dec).
  await page.goto('/blockers');
  await expect(page.getByText(/^Alert: 0 · /)).toBeVisible();
  rule = 'R14';
  await page.reload();
  await expect(page.getByText(/^Alert: 3 · /)).toBeVisible();
  await expect(page.getByRole('row', { name: /3 stores Installed without a client PO/ })).toHaveCount(1);
  rule = 'R50';
  await page.goto('/actions');
  await expect(page.getByText('Can be calibrated: installed, DPIA approved · 3 stores')).toBeVisible();
  await expect(page.getByText('Spain 3')).toBeVisible();
  await page.screenshot({ path: 'test-results/alerts-one-line.png' });
  await page.getByRole('link', { name: /^Open list/ }).click();
  await expect(page).toHaveURL(/\/projects\?.*view=calibration/);
  // An answer still on its way when the test ends is not an error.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

test('on a phone the page comes first and never scrolls sideways; menu and search stay in view (UX audit 6, 17)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ['/', '/projects', '/actions', '/blockers', '/proposals', '/cases', '/commercial']) {
    await page.goto(path);
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toBeVisible();
    expect((await title.boundingBox())?.y ?? 999).toBeLessThan(260);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wide, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
  }
  await page.screenshot({ path: 'test-results/phone-commercial-en.png' });
  // The schedule opens as a list; a report's tables scroll in themselves (visual audit of 25 Dec).
  await page.goto('/installation-schedule');
  await expect(page.getByRole('button', { name: 'Board' })).toBeVisible();
  await page.goto('/client-overview');
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await expect(page.getByRole('article', { name: 'Store installations' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  // A store takes a few short lines, so a long list stays readable (visual audit, step 4).
  await page.goto('/projects');
  const store = page.getByRole('row', { name: /CLIENTA-ES-MAD-001/ });
  await expect(store).toBeVisible();
  expect((await store.boundingBox())?.height ?? 999).toBeLessThan(125);
  // The bell opens what is late for the person.
  await page.getByRole('link', { name: /^(Late for you: \d+|Nothing is late for you)$/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  const menu = page.getByRole('navigation', { name: 'Main' });
  await expect(menu).toBeHidden();
  await page.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('link', { name: 'Projects' }).click();
  await expect(page).toHaveTitle('Projects · OCS');
  await expect(menu).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  await expect(menu.getByRole('link', { name: 'Today', exact: true })).toBeInViewport();
  await expect(page.getByRole('combobox', { name: 'Search' })).toBeInViewport();
});

test('one view is marked as open on every list with views (visual check, 23 Dec)', async ({ page }) => {
  await signInWithPassword(page);
  for (const [path, nav] of [
    ['/projects?view=noDate', 'Views'],
    ['/cases?view=closed', 'Case views'],
  ] as const) {
    await page.goto(path);
    const tabs = page.getByRole('navigation', { name: nav });
    await expect(tabs.locator('[aria-current="page"]')).toHaveCount(1);
  }
});

test('with the server failing a list says so and can be read again (visual audit, 23 Dec, item 8)', async ({
  page,
}) => {
  await signInWithPassword(page);
  let down = true;
  await page.route(/\/api\/(shipments|portfolio|clients|sites)(\?.*)?$/, (route) =>
    down ? route.fulfill({ status: 500, json: { error: 'internal' } }) : route.continue(),
  );
  const failure = page.getByText('Could not load everything.', { exact: false });
  for (const path of ['/weekly-report', '/company-feed', '/shipments']) {
    await page.goto(path);
    await expect(failure.first()).toBeVisible();
    await expect(page.getByText('Loading…', { exact: true })).toHaveCount(0);
  }
  down = false;
  await page.getByRole('button', { name: 'Try again' }).first().click();
  await expect(failure).toHaveCount(0);
});

test('Shipments: a PM records a shipment, confirms it and records its arrival (E14)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.shipments.e2e@example.com', 'Person 20', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Commercial' }).click();
  await pm
    .getByRole('navigation', { name: 'Commercial sections' })
    .getByRole('link', { name: 'Shipments' })
    .click();
  await expect(pm.getByRole('heading', { level: 1, name: 'Shipments' })).toBeVisible();
  // The page opens with a table; forms wait in the panel beside it (visual audit, 23 Dec).
  await expect(pm.getByRole('main').getByRole('textbox')).toHaveCount(0);
  await pm.getByRole('navigation', { name: 'Shipment views' }).getByRole('link', { name: /^All/ }).click();
  const form = pm.getByRole('complementary', { name: 'New shipment' });
  const add = pm.getByRole('button', { name: 'New shipment' });
  const panelOf = (awb: string) => pm.getByRole('complementary', { name: `DHL ${awb}` });
  await add.click();
  await form.getByLabel('Client', { exact: true }).selectOption({ label: 'Client A' });
  await form.getByLabel('Market', { exact: true }).selectOption('ES');
  await expect(form.getByRole('button', { name: 'Save shipment' })).toBeDisabled();
  await form.getByLabel('CLIENTA-ES-MAD-001 · Site 001').check();
  await form.getByLabel('AWB', { exact: true }).fill('AWB-E2E-1');
  await form.getByLabel('What it is for').selectOption({ label: 'Spares' });
  await form.getByLabel('Consignee (person receiving it)').fill('Store manager');
  await form.getByLabel('Declared value (actual sales price)').fill('900.00');
  await form.getByRole('button', { name: 'Save shipment' }).click();
  const row = pm.getByRole('row', { name: /DHL AWB-E2E-1/ });
  await expect(row).toContainText('Planned');
  await row.getByRole('link').click();
  await expect(panelOf('AWB-E2E-1')).toContainText('Spares');
  await panelOf('AWB-E2E-1').getByRole('button', { name: 'Confirm' }).click();
  await panelOf('AWB-E2E-1').getByRole('button', { name: 'Arrived today' }).click();
  await expect(row).toContainText('Delivered');

  // D-77: the factory list, then a shipment for an installation. D-80: missing codes are said and do not hold the confirmation.
  const factory = pm.getByRole('complementary', { name: 'Factory list' });
  const list = pm.getByRole('button', { name: 'Factory list' });
  await list.click();
  // Not connected here: it says so. Connected, the devices land in the field for a person to load.
  await factory.getByRole('button', { name: 'Take the devices' }).click();
  await expect(factory.getByText('The platform is not connected.')).toBeVisible();
  const shipped = { sn: 'SN-E2E-P-1', deviceId: 'AAAA-0000-0000-00F1', model: '04.X.00000', mac: null };
  await pm.route('**/api/device-codes/platform?*', (r) => r.fulfill({ json: { devices: [shipped] } }));
  await factory.getByRole('button', { name: 'Take the devices' }).click();
  await factory.getByRole('button', { name: 'Load 1 devices' }).click();
  await expect(factory.getByText('1 added')).toBeVisible();
  await expect(factory.getByLabel('Rows from Excel, with the header row')).toHaveValue(/SN-E2E-P-1/);
  const table = 'Device ID\tSN\tModel\tMAC\nAAAA-0000-0000-00E1\tSN-E2E-BOX-1\tG6\tAABBCC0000E1';
  await factory.getByLabel('Rows from Excel, with the header row').fill(table);
  await factory.getByRole('button', { name: 'Load 1 devices' }).click();
  await expect(factory.getByText('1 added')).toBeVisible();
  await add.click();
  await form.getByLabel('CLIENTA-ES-MAD-001 · Site 001').check();
  await form.getByLabel('CLIENTA-ES-MAD-002').check();
  await expect(form.getByText('Stores in this shipment: 2')).toBeVisible();
  await form.getByLabel('AWB', { exact: true }).fill('AWB-E2E-2');
  await form.getByLabel('Consignee (person receiving it)').fill('Store manager');
  await form.getByLabel('Declared value (actual sales price)').fill('900.00');
  await form.getByRole('button', { name: 'Save shipment' }).click();
  const boxes = pm.getByRole('row', { name: /DHL AWB-E2E-2/ });
  await expect(boxes).toContainText('No device codes yet');
  await expect(boxes).toContainText('Devices: 0, stores: 2');
  await boxes.getByRole('link').click();
  const open = panelOf('AWB-E2E-2');
  await expect(open.getByRole('button', { name: 'Confirm' })).toBeEnabled();
  await expect(open).toContainText('CLIENTA-ES-MAD-001, CLIENTA-ES-MAD-002');
  // D-81: one list of devices for all stores; a store can still leave before the confirmation.
  await expect(pm.getByLabel(/^Codes of the devices/)).toHaveCount(1);
  await pm.screenshot({ path: 'test-results/shipment-stores-en.png', fullPage: true });
  await open.getByLabel('CLIENTA-ES-MAD-002').uncheck();
  await open.getByRole('button', { name: 'Save the stores' }).click();
  await expect(boxes).toContainText('stores: 1');
  const photo = (name: string, buffer: Buffer) => ({ name, mimeType: 'image/png', buffer });
  await pm
    .getByLabel('Or read photos of the QR codes')
    .setInputFiles([photo('label.png', await QRCode.toBuffer('SN:SN-E2E-BOX-1', { scale: 3, margin: 350 }))]);
  // A small code on a large photo, as on the label of a camera.
  await expect(pm.getByText('Added: SN:SN-E2E-BOX-1')).toBeVisible();
  await expect(pm.getByLabel(/^Codes of the devices/)).toHaveValue('SN:SN-E2E-BOX-1');
  await pm.getByLabel(/^Codes of the devices/).fill('SN:SN-E2E-BOX-1\nSN-E2E-BOX-2');
  await expect(pm.getByRole('row', { name: /SN-E2E-BOX-1/ })).toContainText('AA:BB:CC:00:00:E1');
  await expect(pm.getByRole('row', { name: /^SN-E2E-BOX-2/ })).toContainText('Not linked yet');
  await pm.screenshot({ path: 'test-results/shipments-en.png', fullPage: true });
  await pm.getByRole('button', { name: 'Save 2 devices' }).click();
  await expect(boxes).toContainText('Device ID not linked: 1');
  await open.getByRole('button', { name: 'Confirm' }).click();
  await expect(open.getByRole('button', { name: 'Arrived today' })).toBeVisible();
  // The updated list links what was shipped.
  const updated = 'Device ID\tSN\tModel\nAAAA-0000-0000-00E2\tSN-E2E-BOX-2\tG6';
  await list.click();
  await factory.getByLabel('Rows from Excel, with the header row').fill(updated);
  await factory.getByRole('button', { name: 'Load 1 devices' }).click();
  await expect(factory.getByText('1 shipped devices linked')).toBeVisible();
  await pm.reload();
  await expect(boxes).not.toContainText('Device ID not linked');
  // D-80: no codes and no declared value yet; the value is typed with the confirmation, the codes follow after it.
  await add.click();
  await form.getByLabel('CLIENTA-ES-MAD-002').check();
  await form.getByLabel('AWB', { exact: true }).fill('AWB-E2E-3');
  await form.getByLabel('Consignee (person receiving it)').fill('Store manager');
  await form.getByRole('button', { name: 'Save shipment' }).click();
  const later = pm.getByRole('row', { name: /DHL AWB-E2E-3/ });
  await later.getByRole('link').click();
  const third = panelOf('AWB-E2E-3');
  await expect(third.getByRole('button', { name: 'Confirm' })).toBeDisabled();
  await third.getByLabel('Declared value (actual sales price)').fill('100.00');
  await pm.screenshot({ path: 'test-results/shipment-no-codes-en.png', fullPage: true });
  await third.getByRole('button', { name: 'Confirm' }).click();
  await expect(third.getByRole('button', { name: 'Arrived today' })).toBeVisible();
  await expect(later).toContainText('No device codes yet');
  await pm.getByLabel(/^Codes of the devices/).fill('SN-E2E-LATER-1');
  await pm.getByRole('button', { name: 'Save 1 devices' }).click();
  await expect(later).not.toContainText('No device codes yet');
  // E4 AC3: they arrived, and no store has them in its device list.
  await boxes.getByRole('link').click();
  await open.getByRole('button', { name: 'Arrived today' }).click();
  await expect(boxes).toContainText('Delivered');
  await pm.getByRole('link', { name: 'Device check' }).click();
  // D-81: no store has them yet, which is no difference to repair.
  await expect(pm.getByText('Arrived with AWB-E2E-2, not at a store yet: 2.')).toBeVisible();
  await pm.screenshot({ path: 'test-results/device-check-en.png', fullPage: true });
  await pm.goBack();
  await pm.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(pm.getByRole('heading', { level: 1, name: '发货' })).toBeVisible();
});

test('Knowledge: an article, a link nobody has written yet, a change and its history (D-96)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.wiki.e2e@example.com', 'Person 62', ['pm']);
  await pm.goto('/knowledge');
  await pm.getByRole('button', { name: 'New article' }).click();
  await pm.getByLabel('Title', { exact: true }).fill('Mounting');
  await pm.getByLabel('Text', { exact: true }).fill('First words.\n\nSee [[Ceiling height]].');
  const picture = { name: 'beam.png', mimeType: 'image/png', buffer: await pm.screenshot() };
  await pm.getByLabel('Add a picture').setInputFiles(picture);
  await expect(pm.getByLabel('Text', { exact: true })).toHaveValue(/!\[beam\]\(img\/[0-9a-f-]{36}\)/);
  await pm.getByRole('button', { name: 'Preview' }).click();
  await expect(pm.getByRole('link', { name: 'Ceiling height' })).toBeVisible();
  const shown = pm.getByRole('img', { name: 'beam' });
  await expect.poll(() => shown.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await pm.screenshot({ path: 'test-results/wiki-picture.png', fullPage: true });
  await pm.getByRole('button', { name: 'Save' }).click();
  await expect(pm.getByRole('heading', { name: 'Mounting' })).toBeVisible();
  await pm.getByRole('button', { name: 'Edit' }).click();
  await pm.getByLabel('Text', { exact: true }).fill('Better words.\n\nSee [[Ceiling height]].');
  await pm.getByLabel('What you changed').fill('Clearer');
  await pm.getByRole('button', { name: 'Save' }).click();
  await expect(pm.getByText('Better words.')).toBeVisible();
  await pm.getByRole('button', { name: 'History' }).click();
  await pm.getByText('What changed').click();
  await expect(pm.locator('del', { hasText: 'First words.' })).toBeVisible();
  await pm.getByRole('button', { name: 'Read' }).click();
  await pm.getByRole('link', { name: 'Ceiling height' }).click();
  await pm.getByRole('button', { name: 'Write it' }).click();
  await expect(pm.getByLabel('Title', { exact: true })).toHaveValue('Ceiling height');
});

test('Installer terms: a director records them; a change starts from the terms in force (I1)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.terms.e2e@example.com', 'Person 61', ['director']);
  // Capability matrix (R21): another answer to the same question is refused until it says why.
  await director.goto('/capabilities');
  await expect(director.getByText('No answers recorded yet.')).toBeVisible();
  const answer = director.getByRole('complementary', { name: 'Record an answer' });
  await director.getByRole('button', { name: 'Record an answer' }).click();
  const record = async (status: string, evidence: string) => {
    await answer.getByLabel('Answer', { exact: true }).selectOption({ label: status });
    await answer.getByLabel('Where it comes from').fill(evidence);
    await answer.getByLabel('Answered on').fill('2026-12-01');
    await answer.getByRole('button', { name: 'Save answer' }).click();
  };
  await answer.getByLabel('Feature').fill('Age groups');
  await answer.getByLabel('Device model').fill('Model A');
  await answer.getByLabel('Who answers for it').selectOption({ index: 1 });
  await record('Available', 'Test report 0001');
  await expect(director.getByRole('cell', { name: 'Available' })).toBeVisible();
  await director.getByRole('button', { name: 'Change' }).click();
  await record('Not possible', 'Test report 0002');
  await expect(director.getByText(/^Another answer is in force/)).toBeVisible();
  await answer.getByLabel('Why the answer changes').fill('The first test used another firmware');
  await answer.getByRole('button', { name: 'Save answer' }).click();
  await expect(director.getByText(/^Before: Available \(Tue 1 Dec( 2026)?\)/)).toBeVisible();
  await director.screenshot({ path: 'test-results/knowledge.png', fullPage: true });
  await director.goto('/installer-terms');
  const row = director.getByRole('row', { name: /^Installer Company 01/ });
  await row.getByRole('button', { name: 'Change' }).click();
  await director.getByLabel('Credit limit').fill('5000');
  await director.getByLabel('Payment days').fill('30');
  await director.getByLabel('Valid from').fill('2026-12-01');
  await director.getByLabel('Source (contract, message)').fill('Frame contract');
  await director.getByRole('button', { name: 'Save terms' }).click();
  await expect(row).toContainText('5000.00 EUR');
  await row.getByRole('button', { name: 'Change' }).click();
  await expect(director.getByLabel('Payment days')).toHaveValue('30');
  // One page per installer (visual audit of 25 Dec): its terms and what it holds.
  await director.getByLabel('Show one installer').selectOption({ label: 'Installer Company 01' });
  await expect(row).toBeVisible();
  await expect(director.getByRole('region', { name: 'Installer stock' })).toBeVisible();
  await director.screenshot({ path: 'test-results/installer-page-en.png', fullPage: true });
});

test('Installer stock: received goods are on hand, more than that cannot be used (D-59)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  await page.goto('/installer-stock');
  await expect(page.getByText('Your role cannot see installer stock.')).toBeVisible();
  const pm = await join(browser, page, 'pm.stock.e2e@example.com', 'Person 59', ['pm']);
  await pm.goto('/installer-stock');
  await expect(pm.getByText('No installer stock is recorded yet.')).toBeVisible();
  await pm.getByRole('button', { name: 'Record a movement' }).click();
  await pm.getByLabel('Installer', { exact: true }).selectOption({ label: 'Installer Company 01' });
  await pm.getByLabel('Item').selectOption({ label: 'Sensor G6, white' });
  await pm.getByLabel('How many').fill('4');
  await pm.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(pm.getByRole('row', { name: 'Sensor G6, white 4 0' })).toBeVisible();
  await pm.getByLabel('What happened').selectOption({ label: 'Used for a store' });
  await pm.getByLabel('Used for the store').selectOption({ index: 1 });
  await pm.getByLabel('How many').fill('5');
  await pm.getByRole('button', { name: 'Record', exact: true }).click();
  await expect(pm.getByText('does not have that many on hand')).toBeVisible();
  await pm.screenshot({ path: 'test-results/installer-stock-en.png', fullPage: true });
});

test('Admin → Client systems: a role is recorded, a password is refused, the role is given back (I6)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Client systems' }).click();
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  await page.getByLabel('System', { exact: true }).fill('Client portal');
  await page.getByLabel('Role in the system').fill('Editor');
  await page.getByLabel('Who holds it').selectOption({ index: 1 });
  await page.getByLabel('Granted on').fill('2026-01-10');
  await page.getByLabel('Note (never a password)').fill('password: 123');
  await page.getByRole('button', { name: 'Record role' }).click();
  await expect(page.getByText('no passwords or tokens')).toBeVisible();
  await page.getByLabel('Note (never a password)').fill('');
  await page.getByRole('button', { name: 'Record role' }).click();
  const row = page.getByRole('row', { name: /CLIENTA · Client portal Editor/ });
  await expect(row).toContainText('Held');
  await page.screenshot({ path: 'test-results/client-systems-en.png', fullPage: true });
  await row.getByRole('button', { name: 'Given back today' }).click();
  await expect(row).toContainText('Given back');
});

test('Today: my work, the team and the blockers are tabs of one screen (Vlad, 22 Dec)', async ({ page }) => {
  await signInWithPassword(page);
  const main = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Today' });
  await main.click();
  await expect(page.getByRole('region', { name: 'My work' })).toBeVisible();
  const tabs = page.getByRole('navigation', { name: 'Today sections' });
  await tabs.getByRole('link', { name: 'Team' }).click();
  await expect(page.getByText('Every open action, with an owner and a date')).toBeVisible();
  await tabs.getByRole('link', { name: 'Blockers' }).click();
  await expect(page).toHaveURL(/\/blockers$/);
  await expect(main).toHaveAttribute('aria-current', 'page');
});

test('Blockers: every project blocker in one list, filtered by client (Vlad, 30 Nov)', async ({ page }) => {
  await signInWithPassword(page);
  await page.goto('/blockers');
  await expect(page.getByRole('heading', { level: 1, name: 'Blockers' })).toBeVisible();
  await expect(
    page.getByText(/Alert: \d+ · Readiness at risk: \d+ · No installation date: \d+ · Case: \d+/),
  ).toBeVisible();
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  const list = page.getByRole('region', { name: 'Blockers' });
  await expect(
    list.getByRole('row', {
      name: /CLIENTA-ES-MAD-001 .*No installation date|No installation date .*CLIENTA-ES-MAD-001/,
    }),
  ).toBeVisible();
  await expect(list.getByRole('link', { name: /^CLIENTB-/ })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/blockers-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '阻碍事项' })).toBeVisible();
});

test('Client overview: a director prepares the Friday overview for Client A (D-54)', async ({ page }) => {
  await signInWithPassword(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports' }).click();
  await page
    .getByRole('navigation', { name: 'Reports' })
    .getByRole('link', { name: 'Weekly report' })
    .click();
  await page
    .getByRole('navigation', { name: 'Reports' })
    .getByRole('link', { name: 'Client overview' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Client overview' })).toBeVisible();
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'CLIENTA — Client A' });
  const sheet = page.getByRole('article', { name: 'Store installations' });
  for (const name of ['By country', 'Where each store stands', 'Needs attention', 'Open tickets'])
    await expect(sheet.getByRole('region', { name })).toBeVisible();
  await expect(sheet.getByRole('region', { name: 'By country' }).getByText('Spain')).toBeVisible();
  await expect(sheet.getByText(/CLIENTA-/)).toHaveCount(0);
  // A number per market, not a paragraph of names; the next report opens with the same client.
  await expect(
    sheet
      .getByRole('region', { name: 'Needs attention' })
      .getByText(/: Spain \d+/)
      .first(),
  ).toBeVisible();
  await page.goto('/company-feed');
  await expect(page.getByLabel('Company', { exact: true }).locator('option:checked')).toHaveText(
    'CLIENTA — Client A',
  );
  await page.getByLabel('Country').selectOption({ label: 'Spain' });
  await page.goto('/client-overview');
  await expect(sheet).toBeVisible();
  // On paper there is no word of the app: the sheet is all that is left.
  await page.emulateMedia({ media: 'print' });
  await expect(sheet).toBeVisible();
  for (const name of ['Client overview', 'Before you send it'])
    await expect(page.getByRole('heading', { name })).toBeHidden();
  await expect(page.getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByLabel('Client', { exact: true })).toBeHidden();
  await page.pdf({
    path: 'test-results/client-overview.pdf',
    format: 'A4',
    margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' },
  });
  await page.emulateMedia({ media: null });
  await page.screenshot({ path: 'test-results/client-overview-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '客户概览' })).toBeVisible();
});

test('a PM adds and edits an installation schedule for an existing store', async ({ browser, page }) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.schedule.e2e@example.com', 'Person Schedule', ['pm']);
  await pm
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Installation schedule' })
    .click();
  await pm.getByRole('button', { name: 'Plan a store', exact: true }).click();
  const store = pm.getByLabel('Existing store');
  const label = (await store.locator('option').nth(1).textContent()) ?? '';
  const projectId = label.split(' · ')[0] ?? '';
  expect(projectId).not.toBe('');
  const siteId = (await store.locator('option').nth(1).getAttribute('value')) ?? '';
  const fill = async () => {
    await store.selectOption({ label });
    await pm.getByLabel('Schedule status', { exact: true }).last().selectOption('tentative');
    await pm.getByLabel('Installation date', { exact: true }).fill('2027-01-20');
    await pm.getByLabel('Installer', { exact: true }).fill('Partner Schedule');
    await pm.getByRole('button', { name: 'Save schedule' }).click();
  };
  // SOP-DEL-04 §1: no installation date, tentative included, before the Site Information Card is complete.
  await fill();
  await expect(pm.getByText(/^Record Card complete in Lifecycle/)).toBeVisible();
  await pm.goto(`/sites/${siteId}/lifecycle`);
  for (const [step, name] of [
    ['card_received', 'Card received'],
    ['card_complete', 'Card complete'],
  ] as const) {
    await pm.getByRole('button', { name: 'Record a step', exact: true }).click();
    await pm.getByLabel('Step', { exact: true }).selectOption(step);
    await pm.getByLabel('Date', { exact: true }).fill('2026-11-16');
    await pm.getByRole('button', { name: 'Record step' }).click();
    await expect(pm.getByRole('row', { name: new RegExp(`^${name} Mon 16 Nov`) })).toBeVisible();
  }
  // Vlad, 25 Dec: a camera that is up while the installation is not recorded: the store says so instead of its stage.
  const camera = { sn: 'SN-TO-RECORD-1', model: 'M1', status: 'installed' };
  expect((await pm.request.post(`/api/sites/${siteId}/devices`, { data: camera })).ok()).toBeTruthy();
  await pm.reload();
  await expect(pm.getByText('Installation to record', { exact: true })).toBeVisible();
  await expect(pm.getByText(/^Cameras linked to the store: 1/)).toBeVisible();
  await pm.screenshot({ path: 'test-results/installation-to-record-en.png', fullPage: true });
  await pm.getByRole('button', { name: 'Record the installation' }).click();
  await expect(pm.getByLabel('Step', { exact: true })).toHaveValue('installed');
  await pm
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Installation schedule' })
    .click();
  await pm.getByRole('button', { name: 'Plan a store', exact: true }).click();
  await fill();
  await expect(pm.getByText('Schedule saved.')).toBeVisible();
  await pm.goto('/installation-schedule?view=list', { waitUntil: 'domcontentloaded' });
  const row = pm.getByRole('row').filter({ hasText: projectId });
  await expect(row).toContainText('Wed 20 Jan');
  await row.getByRole('button', { name: 'Edit schedule' }).click();
  await pm.getByLabel('Installation date', { exact: true }).fill('2027-01-21');
  await pm.getByRole('button', { name: 'Save schedule' }).click();
  await expect(row).toContainText('Thu 21 Jan');
  await pm
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Today', exact: true })
    .click();
  await pm
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Installation schedule' })
    .click();
  // The board is the first view (D-69): the store is on its market's line in the week of its date.
  await pm.goto('/installation-schedule?week=2027-01-18');
  const board = pm.getByRole('region', { name: 'Cross-market schedule' });
  await board
    .getByRole('button', { name: /Tentative|Readiness/ })
    .first()
    .click();
  await expect(pm.getByLabel('Installation date', { exact: true })).toHaveValue('2027-01-21');
  await pm.screenshot({ path: 'test-results/installation-schedule.png', fullPage: true });
  // A day being planned on a public holiday: a warning, and the date stays editable.
  await pm.getByLabel('Installation date', { exact: true }).fill('2027-01-01');
  await expect(pm.getByText(/is a public holiday in/)).toBeVisible();
  await pm.goto('/installation-schedule?week=2026-12-28');
  await expect(pm.getByText(/^Public holidays in these weeks: .*1 Jan/)).toBeVisible();
  await pm.screenshot({ path: 'test-results/schedule-holidays.png', fullPage: true });
  await pm.goto('/installation-schedule?view=list');
  const proposal = await pm.request.post(`/api/sites/${siteId}/proposal`, {
    data: { proposalRef: 'E2E-INSTALLATION', items: [{ code: 'G6S-W', count: 3 }] },
  });
  expect(proposal.ok()).toBeTruthy();
  const register = await pm.request.post(`/api/sites/${siteId}/devices`, {
    data: { sn: 'POINT-E2E-SN-001', model: 'G6S', ip: '192.0.2.11' },
  });
  expect(register.ok()).toBeTruthy();
  // Top-bar search on the server finds the device by part of its SN (Vlad, 22 Dec).
  const box = pm.getByRole('combobox', { name: 'Search' });
  await box.fill('e2e-sn-001');
  await expect(pm.getByRole('option')).toContainText(['Device POINT-E2E-SN-001']);
  await box.fill('');
  await pm.getByRole('link', { name: projectId }).click();
  await pm.getByRole('link', { name: 'Installation', exact: true }).click();
  await expect(pm.getByRole('link', { name: 'Points and zones' })).toHaveAttribute('aria-current', 'page');
  const points = pm.getByRole('region', { name: 'Installation points' });
  await expect(points.getByText(/Thu 21 Jan/)).toBeVisible();
  // R57: the letter to the store, as a draft of the PM's own.
  const letter = pm.waitForEvent('download');
  await points.getByRole('link', { name: 'E-mail draft to the store' }).click();
  expect((await letter).suggestedFilename()).toMatch(/^visit-.+\.eml$/);
  // D-82: a store inside a mall is a zone; the points name it.
  await points.getByText('Zones inside the site: 0').click();
  await points.getByRole('button', { name: 'Add zones' }).click();
  await points.getByLabel('Name of the zone').fill('Shop 12');
  await points.getByRole('button', { name: 'Add the zone' }).click();
  await expect(points.getByText('Not on the platform yet')).toBeVisible();
  for (const [number, location] of [
    [1, 'Entrance'],
    [2, 'Checkout'],
    [3, 'Rear door'],
  ] as const) {
    await points.getByRole('button', { name: 'Add device point' }).click();
    await points.getByLabel('Point no.').fill(String(number));
    await points.getByLabel('Location').fill(location);
    if (number === 1) await points.getByLabel('Zone', { exact: true }).selectOption({ label: 'Shop 12' });
    await points.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(points.getByRole('row').filter({ hasText: location })).toBeVisible();
  }
  const entrance = points.getByRole('row').filter({ hasText: 'Entrance' });
  await expect(entrance).toContainText('Shop 12 · Entrance');
  await entrance.getByRole('button', { name: 'Link device' }).click();
  await points.getByLabel('Registered device / SN').selectOption({ label: 'POINT-E2E-SN-001 · G6S' });
  await points.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(entrance).toContainText('POINT-E2E-SN-001');
  await expect(entrance).toContainText('Device was not shipped to this store');
  // D-81: a camera nobody registered: the code on its label is enough.
  const checkout = points.getByRole('row').filter({ hasText: 'Checkout' });
  await checkout.getByRole('button', { name: 'Link device' }).click();
  await points.getByLabel('Code on the device').fill('POINT-E2E-SN-002');
  await points.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(checkout).toContainText('POINT-E2E-SN-002');
  await pm.reload({ waitUntil: 'domcontentloaded' });
  await expect(entrance).toContainText('192.0.2.11');
  await expect(points.getByRole('row')).toHaveCount(4);
  // Acceptance: only the file is chosen; the folder (08) is fixed.
  const acceptance = pm.getByRole('region', { name: 'Acceptance and handover' });
  await acceptance.getByRole('button', { name: 'Add a file' }).click();
  await expect(acceptance.getByLabel('Belongs to')).toHaveCount(0);
  await acceptance.getByLabel('File', { exact: true }).setInputFiles({
    name: 'Handover-E2E.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4 test'),
  });
  await acceptance.getByRole('button', { name: 'Attach file' }).click();
  await expect(acceptance.getByRole('row', { name: /Handover-E2E\.pdf 08/ })).toBeVisible();
  await pm.screenshot({ path: 'test-results/installation-workbench.png', fullPage: true });
  // Vlad, 25 Dec: confirming something at the bottom of the tab leaves the page where it was, not at its top.
  await pm.getByRole('link', { name: 'Lifecycle', exact: true }).click();
  await pm.setViewportSize({ width: 1280, height: 420 });
  const steps = pm.getByRole('region', { name: 'Lifecycle' });
  const agree = steps.getByRole('button', { name: 'Date agreed with the market' });
  await agree.scrollIntoViewIfNeeded();
  expect(await pm.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await agree.click();
  await expect(agree).toHaveCount(0);
  await pm.waitForTimeout(500); // the router scrolls after it has drawn the page
  expect(await pm.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await steps.getByRole('button', { name: 'Record a step' }).click();
  await expect(steps.getByRole('button', { name: 'Record step' })).toBeVisible();
  await pm.waitForTimeout(500);
  expect(await pm.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('every built screen opens and shows its title', async ({ page }) => {
  test.skip(SCREENS.length === 0, 'no screens built yet');
  await signInWithPassword(page);
  for (const screen of SCREENS) {
    await page.goto(screen.path);
    await expect(page.getByRole('heading', { level: 1, name: screen.heading })).toBeVisible();
  }
  // case-rules "Metrics": this week's cases of the tests above are counted; one row per team.
  await page.goto('/cases');
  await page.getByRole('link', { name: 'Team figures' }).click();
  await expect(page.getByRole('row', { name: /^Opened [1-9]/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /^Algorithms \d+ / })).toBeVisible();
  await page.screenshot({ path: 'test-results/team-figures-en.png', fullPage: true });
});

test('the side navigation is one flat list of areas, no folding sections (interface revision, Vlad 21 Dec)', async ({
  page,
}) => {
  await signInWithPassword(page);
  const nav = page.getByRole('navigation', { name: 'Main', exact: true });
  await expect(nav.locator('summary')).toHaveCount(0);
  await nav.getByRole('link', { name: 'Commercial' }).click();
  const tabs = page.getByRole('navigation', { name: 'Commercial sections' });
  await expect(tabs.getByRole('link')).toHaveText([
    'Overview',
    'Client quotations',
    'DPIA / LPA by country',
    'Installation costs',
    'Shipments',
    'Device check',
    'Installers',
  ]);
  await tabs.getByRole('link', { name: 'Shipments' }).click();
  await expect(nav.getByRole('link', { name: 'Commercial' })).toHaveAttribute('aria-current', 'page');
  await page.screenshot({ path: 'test-results/nav-revision-en.png', fullPage: true });
});

async function signInWithPassword(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.OCS_E2E_ADMIN_EMAIL ?? '');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Two-factor code' })).toBeVisible();
  await page.getByLabel('Code from your authenticator app').fill(code());
  await page.getByRole('button', { name: 'Verify' }).click();
  await expectShell(page);
}

/** The signed-in admin invites a staff member, who joins with password + TOTP; returns their page. */
async function join(browser: Browser, admin: Page, email: string, name: string, roles: string[]) {
  const res = await admin.request.post('/api/users/invitations', { data: { email, roles } });
  expect(res.status()).toBe(201);
  const { link } = (await res.json()) as { link: string };
  const page = await (await contextWithSections(browser)).newPage();
  await page.goto(link);
  await acceptInvite(page, name, PASSWORD);
  return page;
}

test('Project notes: add, mark for the client, edit with history; each save in the timeline (D-57)', async ({
  page: admin,
  browser,
}) => {
  await signInWithPassword(admin);
  const page = await join(browser, admin, 'pm.notes.e2e@example.com', 'Person 21', ['pm']);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  const notes = page.getByRole('region', { name: 'Project notes' });
  await notes.getByRole('button', { name: 'Add a note' }).click();
  await notes.getByLabel('New note').fill('Ceiling access only after 20:00');
  await notes.getByRole('button', { name: 'Save note' }).click();
  const card = notes.getByRole('listitem').filter({ hasText: 'Ceiling access only after 20:00' });
  await card.getByRole('button', { name: 'Edit' }).click();
  await notes.getByLabel('Edit note').fill('Ceiling access after 20:00, keys at security');
  const editor = notes.getByRole('listitem').filter({ has: page.getByLabel('Edit note') });
  await editor.getByLabel('Shown to the client').check();
  await editor.getByRole('button', { name: 'Save note' }).click();
  const edited = notes.getByRole('listitem').filter({ hasText: 'keys at security' }).first();
  await expect(edited).toContainText('Shown to the client');
  await edited.getByText('History (2 saves)').click();
  await expect(edited).toContainText('Ceiling access only after 20:00');
  await page.screenshot({ path: 'test-results/project-notes-en.png', fullPage: true });
  await page.getByRole('link', { name: 'Discussion' }).click();
  await expect(page.getByText('Note edited')).toBeVisible();
  await expect(page.getByText('Note added').first()).toBeVisible();
});

test('Timeline: a PM hides a client-visible item from the client and shows it again (D-57 (3))', async ({
  page: admin,
  browser,
}) => {
  await signInWithPassword(admin);
  const page = await join(browser, admin, 'pm.hide.e2e@example.com', 'Person 22', ['pm']);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await page.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await page.getByRole('link', { name: 'Discussion' }).click();
  const item = page.getByRole('listitem').filter({ hasText: 'Provide the floor plan' }).first();
  await expect(item).toContainText('Shown to the client');
  await item.getByRole('button', { name: 'Hide from the client' }).click();
  await expect(item).toContainText('Hidden from the client');
  await page.screenshot({ path: 'test-results/feed-hide-en.png', fullPage: true });
  await item.getByRole('button', { name: 'Show to the client' }).click();
  await expect(item).toContainText('Shown to the client');
});

test('Company feed: the latest updates of all projects of Client A, each with its project (D-57 (1))', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Reports' }).click();
  await page.getByRole('navigation', { name: 'Reports' }).getByRole('link', { name: 'Company feed' }).click();
  await page.getByLabel('Company').selectOption({ label: 'CLIENTA — Client A' });
  const latest = page.getByRole('region', { name: 'Latest updates' });
  await expect(latest.getByText('Provide the floor plan')).toBeVisible();
  await expect(latest.getByRole('link', { name: /^CLIENTA-/ }).first()).toBeVisible();
  await page.getByLabel('Country').selectOption({ label: 'Spain' });
  await expect(latest.getByText('Provide the floor plan')).toBeVisible();
  await page.screenshot({ path: 'test-results/company-feed-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '公司动态' })).toBeVisible();
});

test('Market input: a director opens the form for a store and edits an answer in place; it is saved (MI-2, D-37)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.mi.e2e@example.com', 'Person 30', ['director']);
  // The seed loads the Market Input templates v1 and v2 (tools/seed), so the store can open it.
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await director.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await director.getByRole('link', { name: 'Market input', exact: true }).click();
  await expect(director.getByText('No Market Input form is open for this store yet.')).toBeVisible();
  // MI-5: no link is offered while the market's page is closed; with access on (test-only API) it is issued and revoked.
  await expect(director.getByText('Not available yet:', { exact: false })).toBeVisible();
  const refused = await director.request.post(`/api/clients/${randomUUID()}/market-links`, { data: {} });
  expect(refused.status()).toBe(409);
  await director.route(/\/api\/.*market-links/, async (route) => {
    const url = new URL(route.request().url());
    url.port = String(MARKET_API_PORT);
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await director.reload();
  const lastDay = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
  await director.getByLabel('Last day').fill(lastDay);
  await director.getByLabel('E-mail domains of the client').fill('@example.test');
  await director.getByRole('button', { name: 'Issue the link' }).click();
  await expect(director.getByLabel('Link to send to the market')).toHaveValue(/\/market#.{20,}$/);
  await expect(director.getByText(`Open until ${lastDay}`)).toBeVisible();
  await expect(director.getByText('For people with an address at: example.test')).toBeVisible();
  await director.screenshot({ path: 'test-results/market-link-en.png', fullPage: true });
  await director.getByRole('button', { name: 'Revoke the link' }).click();
  await director.getByLabel('Reason', { exact: true }).fill('Issued as a test');
  await director.getByRole('button', { name: 'Revoke now' }).click();
  await expect(director.getByRole('button', { name: 'Issue the link' })).toBeVisible();
  await director.getByRole('button', { name: 'Open a form' }).click();
  await director.getByLabel('Form', { exact: true }).selectOption({ label: 'Vionvision Market Input v2' });
  await director.getByRole('button', { name: 'Open form' }).click();
  const storeId = director.getByLabel(/^Store ID/);
  await expect(storeId).toHaveValue('');
  await storeId.fill('ES-MAD-001');
  await storeId.press('Tab');
  await expect(director.getByText('Saved.')).toBeVisible();
  await director.reload();
  await expect(director.getByLabel(/^Store ID/)).toHaveValue('ES-MAD-001');
  // The form opens a section at a time (visual audit of 25 Dec).
  const checklist = () => director.getByRole('button', { name: 'Open: Readiness checklist' }).click();
  await director.screenshot({ path: 'test-results/market-sections-en.png', fullPage: true });
  // D-70: a checklist item that does not apply waits for its reason, then keeps it.
  await checklist();
  await director.getByLabel(/^Permits/).selectOption({ label: 'Not applicable' });
  await expect(director.getByRole('button', { name: 'Save item' })).toBeDisabled();
  await director.getByLabel('Why it does not apply').fill('Street store, no mall');
  await director.getByRole('button', { name: 'Save item' }).click();
  await expect(director.getByRole('button', { name: 'Save item' })).toHaveCount(0);
  await director.reload();
  await checklist();
  await expect(director.getByLabel('Why it does not apply')).toHaveValue('Street store, no mall');
  // D-37 decision 4: the director switches an item off for this store; it is listed apart with the reason.
  const permits = director
    .getByRole('listitem')
    .filter({ has: director.getByLabel(/^Permits/) })
    .last();
  await permits.getByRole('button', { name: 'Set up item' }).click();
  await permits.getByLabel('Reason', { exact: true }).fill('Never needed here');
  await permits.getByRole('button', { name: 'Save setting' }).click();
  await expect(director.getByText(/^Permits.* · This store · Never needed here$/)).toBeVisible();
  // The Lifecycle step names what the checklist still lacks.
  await director.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await director.getByRole('link', { name: 'Lifecycle', exact: true }).click();
  await director.getByRole('button', { name: 'Record a step', exact: true }).click();
  await director.getByLabel('Step', { exact: true }).selectOption('readiness_confirmed');
  await expect(
    director.getByText(/^Checklist: 0 of 8 items settled\. Still open: Installation date/),
  ).toBeVisible();
  // R36 (D-79): the go/no-go names the open readiness items and waits for a reason.
  await director.getByLabel('Step', { exact: true }).selectOption('go_no_go');
  await director.getByLabel('Date', { exact: true }).fill('2026-11-16');
  await expect(director.getByText(/^No go yet\. Readiness items still open: /)).toBeVisible();
  const earlier = director.getByLabel('Done as well');
  if (await earlier.count()) await earlier.check();
  await expect(director.getByRole('button', { name: 'Record step' })).toBeDisabled();
  await director.getByLabel('Why go all the same').fill('The installer brings one');
  await expect(director.getByRole('button', { name: 'Record step' })).toBeEnabled();
  await director.screenshot({ path: 'test-results/go-no-go-en.png', fullPage: true });
  // Vlad, 25 Dec: the gate Site readiness is the step Readiness confirmed, so the list offers it once.
  const gates = [
    { key: 'site_readiness', name: 'Site readiness' },
    { key: 'survey', name: 'Survey' },
  ];
  // I10: a firewall list (documentation addresses); the PM chooses it for the client on the installer's site page.
  const line = { purpose: 'data', hosts: ['data.example.com'], ip: '192.0.2.10', ports: [443, 1883] };
  const list = { platform: 'store', region: 'Region 1', lines: [line] };
  expect((await director.request.post('/api/network', { data: list })).ok()).toBeTruthy();
  const own = await director.request.post('/api/gate-templates', {
    data: { clientId: null, countryCode: 'ES', name: 'Readiness gate', gates },
  });
  expect(own.ok()).toBeTruthy();
  await director.reload();
  const steps = director.getByLabel('Step', { exact: true });
  await expect(steps.getByRole('option', { name: 'Survey' })).toHaveCount(1);
  await expect(steps.getByRole('option', { name: 'Readiness confirmed' })).toHaveCount(1);
  await expect(steps.getByRole('option', { name: 'Site readiness' })).toHaveCount(0);
  const { id } = (await own.json()) as { id: string };
  expect((await director.request.post(`/api/gate-templates/${id}/archive`, { data: {} })).ok()).toBeTruthy();
});

test('Market input: an AI agent suggests answers through MCP; the director rejects one with a reason and accepts the other (MI-3, D-56 (2))', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.proposals.e2e@example.com', 'Person 31', ['director']);
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await director.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await director.getByRole('link', { name: 'Market input', exact: true }).click();
  // The form opened by the test above; the agent acts as this director with a personal token (D-61).
  const siteId = /\/sites\/([^/]+)/.exec(new URL(director.url()).pathname)?.[1] ?? '';
  const forms = (await (await director.request.get(`/api/sites/${siteId}/forms`)).json()) as {
    requests: { id: string }[];
  };
  const requestId = forms.requests[0]?.id ?? '';
  const made = await director.request.post('/api/agent-tokens', {
    data: { name: 'E2E mail agent', days: 1 },
  });
  const { token } = (await made.json()) as { token: string };
  const call = await director.request.post('/mcp', {
    headers: { accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, cookie: '' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'forms_answer_propose',
        arguments: {
          requestId,
          answers: [
            { field: 'store_id', value: 'ES-MAD-002' },
            { field: 'city', value: 'Barcelona' },
          ],
          sourceMessage: '<e2e-proposal-1@example.com>',
        },
      },
    },
  });
  expect(call.status()).toBe(200);
  expect(((await call.json()) as { result?: { isError?: boolean } }).result?.isError).not.toBe(true);

  await director.reload();
  const list = director.getByRole('region', { name: 'AI suggestions to decide (2)' });
  await expect(list.getByText('Store ID: ES-MAD-002')).toBeVisible();
  await expect(
    list.getByText(/^Now: ES-MAD-001 · suggested by .* from <e2e-proposal-1@example.com>/),
  ).toBeVisible();
  // Vlad, 8 Dec: the reason field shows only after Reject; an empty reason is refused; Cancel closes it.
  await expect(list.getByLabel('Reason to reject')).toBeHidden();
  await list.getByRole('button', { name: 'Reject: City' }).click();
  await list.getByRole('button', { name: 'Reject: City' }).click();
  await expect(list.getByText('Type a reason to reject.')).toBeVisible();
  await list.getByRole('button', { name: 'Cancel' }).click();
  await expect(list.getByLabel('Reason to reject')).toBeHidden();

  await list.getByRole('button', { name: 'Accept: Store ID' }).click();
  await expect(director.getByRole('region', { name: 'AI suggestions to decide (1)' })).toBeVisible();
  await expect(director.getByLabel(/^Store ID/)).toHaveValue('ES-MAD-002');

  const left = director.getByRole('region', { name: 'AI suggestions to decide (1)' });
  await left.getByRole('button', { name: 'Reject: City' }).click();
  await left.getByLabel('Reason to reject').fill('The store is in Madrid');
  await left.getByRole('button', { name: 'Reject: City' }).click();
  await expect(director.getByRole('heading', { name: /^AI suggestions to decide/ })).toBeHidden();
});

test('Devices tab: an AI agent proposes a device through MCP; the PM edits the SN and accepts it (D-58, Vlad 8 Dec)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.aiproposals.e2e@example.com', 'Person 32', ['pm']);
  await pm.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await pm.getByRole('link', { name: 'Devices and network', exact: true }).click();
  const siteId = /\/sites\/([^/]+)/.exec(new URL(pm.url()).pathname)?.[1] ?? '';
  const made = await pm.request.post('/api/agent-tokens', { data: { name: 'E2E device agent', days: 1 } });
  const { token } = (await made.json()) as { token: string };
  const call = await pm.request.post('/mcp', {
    headers: { accept: 'application/json, text/event-stream', authorization: `Bearer ${token}`, cookie: '' },
    data: {
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'work_proposal_create',
        arguments: {
          siteId,
          targetCommand: 'devices.device.register',
          input: { siteId, sn: 'SN-E2E-AI-1', model: 'G6' },
          source: { kind: 'mail', ref: '<e2e-device-1@example.com>', label: 'Partner A mail' },
        },
      },
    },
  });
  expect(call.status()).toBe(200);
  expect(((await call.json()) as { result?: { isError?: boolean } }).result?.isError).not.toBe(true);

  await pm.reload();
  const list = pm.getByRole('region', { name: 'AI proposals to decide (1)' });
  await expect(list.getByRole('row', { name: 'Serial number SN-E2E-AI-1' })).toBeVisible();
  await expect(list.getByRole('row', { name: 'Model G6' })).toBeVisible();
  await expect(list.getByText(/from Partner A mail$/)).toBeVisible();
  await list.getByRole('button', { name: 'Edit: Register device' }).click();
  await list.getByLabel('Serial number').fill('SN-E2E-AI-2');
  await list.getByRole('button', { name: 'Save and accept' }).click();
  await expect(pm.getByRole('region', { name: /^AI proposals to decide/ })).toBeHidden();
  await expect(
    pm.getByRole('region', { name: 'Devices & network' }).getByText('SN-E2E-AI-2').first(),
  ).toBeVisible();

  // I8 (D-58): its count against a manual one, judged by what the client accepts.
  // D-34 C2: the DPIA of the country is approved (test above): asked for, access opened, done.
  const calibration = pm.getByRole('region', { name: 'Calibration' });
  await expect(calibration.getByText('DPIA approved')).toBeVisible();
  await calibration.getByRole('button', { name: 'Ask for calibration' }).click();
  await calibration.getByLabel('Asked for on').fill('2026-01-09');
  await calibration.getByLabel('Message it was asked in').fill('Message 0003');
  await calibration.getByRole('button', { name: 'Record request' }).click();
  await expect(calibration.getByText(/Asked for on Fri 9 Jan( 2026)? \(Message 0003\)\./)).toBeVisible();
  // Vlad, 25 Dec: every store waiting for its calibration as a view of Projects, with what it waits for.
  const technicalTab = pm.url();
  await pm
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Projects', exact: true })
    .click();
  await pm
    .getByRole('navigation', { name: 'Views' })
    .getByRole('link', { name: 'Waiting for calibration 1' })
    .click();
  // D-98: the cameras to check are a view beside it; the platform reads nothing here.
  await expect(pm.getByRole('navigation', { name: 'Views' })).not.toContainText('Cameras to check');
  const waiting = pm.getByRole('row', { name: /CLIENTA-ES-MAD-001/ });
  await expect(pm.getByRole('table')).toContainText('Can be calibrated, no approval needed');
  await waiting.getByRole('checkbox').check();
  await expect(pm.getByRole('button', { name: 'Calibrated (1)' })).toBeEnabled();
  // Hours of access from tomorrow 14:00: the calibration team sees when it may begin, and cannot record it before.
  await pm.getByRole('button', { name: 'Approved (1)' }).click();
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  await pm.getByLabel('Access opens (your time)').fill(`${tomorrow}T14:00`);
  await pm.getByRole('button', { name: 'Approved (1)' }).last().click();
  await expect(pm.getByRole('table')).toContainText('Approved, opens later');
  await expect(pm.getByRole('button', { name: 'Calibrated (0)' })).toBeDisabled();
  await expect(waiting).toContainText('14:00');
  await pm.screenshot({ path: 'test-results/calibration-queue-en.png', fullPage: true });
  await pm.goto(technicalTab);
  await calibration.getByRole('button', { name: 'Open the access' }).click();
  await calibration.getByLabel('Access opens (your time)').fill('2026-01-10T08:00');
  await calibration.getByRole('button', { name: 'Save access' }).click();
  await calibration.getByRole('button', { name: 'Calibration is done' }).click();
  await pm.screenshot({ path: 'test-results/calibration-store-en.png', fullPage: true });
  await calibration.getByLabel('Calibrated on').fill('2026-01-10');
  await calibration.getByLabel('Result').fill('Counts match the video');
  await calibration.getByRole('button', { name: 'Record calibration' }).click();
  await expect(
    calibration.getByText(/Calibrated on Sat 10 Jan( 2026)?: Counts match the video/),
  ).toBeVisible();
  const accuracy = pm.getByRole('region', { name: 'Accuracy tests' });
  await accuracy.getByText('Set what the client accepts').click();
  await accuracy.getByLabel('At least, %').fill('95');
  await accuracy.getByLabel('Where it was agreed').fill('Contract, annex 2');
  await accuracy.getByRole('button', { name: 'Save threshold' }).click();
  await expect(accuracy.getByText('the client accepts 95 % or more')).toBeVisible();
  await accuracy.getByText('Record a test').click();
  await accuracy.getByLabel('Device (SN)').selectOption('SN-E2E-AI-2');
  await accuracy.getByLabel('What was counted').first().selectOption('people_in');
  await accuracy.getByLabel('From (time of the store)').fill('2026-01-10T10:00');
  await accuracy.getByLabel('To (time of the store)').fill('2026-01-10T11:00');
  await accuracy.getByLabel('System count').fill('90');
  // Two tests of the same point, summed.
  await accuracy.getByRole('button', { name: 'Add another test' }).click();
  const second = accuracy.getByRole('group', { name: 'Test 2' });
  await second.getByLabel('From (time of the store)').fill('2026-01-10T12:00');
  await second.getByLabel('To (time of the store)').fill('2026-01-10T12:30');
  await second.getByLabel('System count').fill('50');
  await second.getByLabel('Manual count').fill('50');
  await accuracy.getByLabel('Several tests of this point').selectOption('these');
  await accuracy.getByLabel('Manual count').first().fill('100');
  await accuracy.getByRole('button', { name: 'Record test' }).click();
  const counted = accuracy.getByRole('row', { name: /SN-E2E-AI-2 — People in/ });
  await expect(counted).toHaveCount(2);
  await expect(counted.first()).toContainText('93.3 % from 2 tests summed');
  await expect(counted.first()).toContainText('Below the threshold');
  // D-108: the sheet of the engineers, pasted from Excel.
  await accuracy.getByText('Load a test sheet').click();
  const heads = ['点位', '点位等级', '日期', '开始时间', '结束时间', '系统人次', '人工人次'];
  const lines = [heads, ['Door 1', 'L2', '2026-01-10', '17:00', '17:10', '20', '20']];
  await accuracy.getByLabel('Test sheet', { exact: true }).fill(lines.map((l) => l.join('\t')).join('\n'));
  await accuracy.getByLabel('Where it comes from').fill('Sheet of 10 Jan');
  await accuracy.screenshot({ path: 'test-results/accuracy-sheet-en.png' });
  await accuracy.getByRole('button', { name: 'Record the tests (1)' }).click();
  await expect(accuracy.getByText('1 recorded, 0 were recorded before.')).toBeVisible();
  await expect(accuracy.getByText('L2 · People in and out: 100 % over 1 points')).toBeVisible();
  await accuracy.screenshot({ path: 'test-results/accuracy-en.png' });

  // D-76: from the serial number to the page of the device; an entry of its log with a photo.
  const technical = new URL(pm.url()).pathname;
  await accuracy.getByRole('link', { name: 'SN-E2E-AI-2' }).first().click();
  const log = pm.getByRole('region', { name: 'Device log' });
  await log.getByLabel('When (your time)').fill('2026-01-10T10:30');
  await log.getByLabel('What was done and the result').fill('Angle set to 30 degrees');
  await log.getByRole('button', { name: 'Add to the log' }).click();
  await expect(log.getByText('Angle set to 30 degrees')).toBeVisible();
  const PNG =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  await log.getByLabel('Add photos or files').setInputFiles({
    name: 'angle.png',
    mimeType: 'image/png',
    buffer: Buffer.from(PNG, 'base64'),
  });
  await expect(log.getByRole('img', { name: 'angle.png' })).toBeVisible();
  await expect(pm.getByRole('region', { name: 'Accuracy tests' })).toContainText('Below the threshold');
  // The head of a table at the top of a card covers no row.
  const headOffset = await pm
    .getByRole('table', { name: 'Accuracy tests' })
    .evaluate(
      (table) =>
        (table.querySelector('thead th')?.getBoundingClientRect().top ?? NaN) -
        table.getBoundingClientRect().top,
    );
  expect(Math.abs(headOffset)).toBeLessThan(2);
  await pm.screenshot({ path: 'test-results/device-log-en.png', fullPage: true });
  await pm.goto(technical);

  // I9 (D-58): a batch with a known problem, by the start of its SNs; the device shows it until it is archived.
  const director = await join(browser, page, 'director.batch.e2e@example.com', 'Person 64', ['director']);
  await director.goto(new URL(pm.url()).pathname);
  await director.getByRole('button', { name: 'Known firmware problem (engineer)' }).click();
  await director.getByLabel('Model', { exact: true }).last().fill('G6');
  await director.getByLabel('Batch: how its SNs start').fill('SN-E2E-AI');
  await director.getByLabel('What goes wrong').fill('Image turned by 180°');
  await director.getByRole('button', { name: 'Record problem' }).click();
  await expect(director.getByText('Saved.', { exact: true }).first()).toBeVisible();
  await director.reload();
  const device = director
    .getByRole('region', { name: 'Known problems of the firmware' })
    .getByRole('listitem')
    .filter({ hasText: 'Image turned by 180°' });
  await expect(device).toContainText('SN-E2E-AI-2');
  await device.getByText('Solved?').click();
  await device.getByLabel('Why it is closed').fill('Fixed on site');
  await device.getByRole('button', { name: 'Archive the problem' }).click();
  await expect(device).toBeHidden();
  // R22: a change to live devices waits for the client's notice, is made, then checked.
  await pm.goto('/live-changes');
  await pm.getByRole('button', { name: 'Plan a change' }).click();
  const form = pm.getByRole('complementary', { name: 'Plan a change' });
  await form.getByLabel('What will change and why').fill('Firmware 2');
  await form.getByLabel('Find stores (name or project ID)').fill('CLIENTA-ES-MAD-001');
  await form.getByRole('checkbox', { name: /^CLIENTA-ES-MAD-001/ }).check();
  await form.getByLabel('Planned day').fill('2026-01-12');
  await form.getByLabel('Owner').selectOption({ label: 'Person 32' });
  await form.getByLabel('Tested or reviewed (where)').fill('Test report 0001');
  await form.getByLabel('How to undo it, and how a failure shows').fill('Back to firmware 1');
  await form.getByRole('button', { name: 'Save plan' }).click();
  const change = pm.getByRole('region', { name: /^Mon 12 Jan( 2026)? · Firmware: Firmware 2$/ });
  await expect(change.getByText('Client not told yet')).toBeVisible();
  await change.getByLabel('How the client agreed').selectOption({ label: 'Client approved' });
  await change.getByLabel('On', { exact: true }).fill('2026-01-11');
  await change.getByLabel('Where it is written').fill('Message 0004');
  await change.getByRole('button', { name: 'Record notice' }).click();
  await change.getByLabel('Made on').fill('2026-01-12');
  await change.getByRole('button', { name: 'Record as made' }).click();
  await expect(change.getByText('Made, not checked yet')).toBeVisible();
  await change.getByLabel('How it went').selectOption({ label: 'Succeeded' });
  await change.getByLabel('On-site check or platform log').fill('Platform log, device online');
  await change.getByRole('button', { name: 'Record outcome' }).click();
  await expect(change.getByText('Succeeded')).toBeVisible();
  await pm.screenshot({ path: 'test-results/live-changes.png', fullPage: true });
});

test('a server error never reads as "nothing to do" (UX audit 22 Dec, item 1)', async ({ page, browser }) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.loadfail.e2e@example.com', 'Person 39', ['pm']);
  await pm.route(/\/api\/(actions|programme-tracker|cases|proposals|confirmations)/, (r) =>
    r.fulfill({ status: 500, body: '{}' }),
  );
  for (const [path, allClear] of [
    ['/', 'Nothing here.'],
    ['/blockers', 'Nothing blocks a project right now.'],
    ['/proposals', 'Every proposal is decided.'],
    ['/cases', 'Your role may not see cases.'],
  ] as const) {
    await pm.goto(path);
    await expect(pm.getByRole('alert').first()).toContainText('Could not load everything');
    await expect(pm.getByText(allClear)).toBeHidden();
  }
  await pm.unroute(/\/api\/(actions|programme-tracker|cases|proposals|confirmations)/);
  await pm.getByRole('button', { name: 'Try again' }).first().click();
  await expect(pm.getByRole('alert')).toBeHidden();
});

test('My desk and Overview: a director rejects one AI proposal on Home and accepts another on the store (D-58, issue 295)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.desk.e2e@example.com', 'Person 33', ['director']);
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  const siteId = /\/sites\/([^/]+)/.exec(new URL(director.url()).pathname)?.[1] ?? '';
  const made = await director.request.post('/api/agent-tokens', {
    data: { name: 'E2E desk agent', days: 1 },
  });
  const { token } = (await made.json()) as { token: string };
  for (const [n, title] of [
    // As long as a title may be: it must not push the store and the decision off the screen.
    [1, `E2E AI action to reject ${'with a long text '.repeat(16)}`.trim()],
    [2, 'E2E AI action to accept'],
  ] as const) {
    const call = await director.request.post('/mcp', {
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
        cookie: '',
      },
      data: {
        jsonrpc: '2.0',
        id: n,
        method: 'tools/call',
        params: {
          name: 'work_proposal_create',
          arguments: {
            siteId,
            targetCommand: 'work.action.create',
            input: {
              siteId,
              title,
              owner: { name: 'Person A' },
              due: '2027-01-15',
              source: { kind: 'mail' },
            },
            source: { kind: 'mail', ref: `<e2e-desk-${String(n)}@example.com>`, label: 'Client A mail' },
          },
        },
      },
    });
    expect(call.status()).toBe(200);
    expect(((await call.json()) as { result?: { isError?: boolean } }).result?.isError).not.toBe(true);
  }

  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decisions' }).click();
  // The inbox (D-69): both proposals under their sources; the open one is decided on the right.
  const desk = director.getByRole('group', { name: 'AI proposals' });
  await desk.getByRole('button', { name: /^E2E AI action to reject/ }).click();
  await expect(desk.getByRole('link', { name: 'CLIENTA-ES-MAD-001' })).toBeVisible();
  await director.screenshot({ path: 'test-results/proposals-desk-en.png', fullPage: true });
  await director.getByRole('button', { name: 'Switch to Chinese' }).click();
  await expect(director.getByRole('heading', { level: 1, name: '决定' })).toBeVisible();
  await director.screenshot({ path: 'test-results/proposals-desk-zh.png', fullPage: true });
  await director.getByRole('button', { name: '切换为英文' }).click();
  await desk.getByRole('button', { name: /^E2E AI action to reject/ }).click();
  await desk.getByRole('button', { name: 'Reject: Action' }).click();
  await desk.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(desk.getByText('Type a reason to reject.')).toBeVisible();
  await desk.getByLabel('Reason to reject').fill('Already agreed by phone');
  await desk.getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(desk.getByText('E2E AI action to reject')).toBeHidden();
  // Undo gives it back: nothing was recorded yet. Then it is rejected for good.
  await desk.getByRole('button', { name: 'Undo' }).click();
  await expect(desk.getByRole('button', { name: /^E2E AI action to reject/ })).toBeVisible();
  await desk.getByRole('button', { name: 'Reject: Action' }).click();
  await desk.getByRole('button', { name: 'Already in OCS' }).click();
  const sent = director.waitForResponse((r) => r.url().endsWith('/decide'));
  await desk.getByRole('button', { name: 'Reject', exact: true }).click();
  expect((await sent).status()).toBe(200);
  await director
    .getByRole('navigation', { name: 'Decision sections' })
    .getByRole('link', { name: /^Decided/ })
    .click();
  await expect(director.getByRole('row', { name: /E2E AI action to reject/ })).toContainText(
    'Already in OCS',
  );
  const reach = await director.getByRole('table').evaluate((el) => el.getBoundingClientRect().right);
  expect(reach).toBeLessThanOrEqual(director.viewportSize()?.width ?? 0);
  // The head of a column filters by its values.
  await director.getByRole('button', { name: 'Filter: Decision' }).click();
  await director
    .getByRole('dialog', { name: 'Filter: Decision' })
    .getByRole('checkbox', { name: /^Accepted \d+$/ })
    .check();
  await expect(director.getByRole('row', { name: /E2E AI action to reject/ })).toBeHidden();
  await expect(director.getByText(/^\d+ of \d+ shown/)).toBeVisible();
  await director.screenshot({ path: 'test-results/column-filter-en.png' });
  await director.keyboard.press('Escape');
  await director.getByRole('button', { name: 'Clear filters' }).click();
  await expect(director.getByRole('row', { name: /E2E AI action to reject/ })).toBeVisible();
  await director.goBack();

  await desk.getByRole('button', { name: /^E2E AI action to accept/ }).click();
  await desk.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  const overview = director.getByRole('region', { name: /^AI proposals to decide/ });
  await expect(overview.getByText('E2E AI action to reject')).toBeHidden();
  const openActions = director
    .getByRole('region', { name: 'Open items' })
    .getByRole('listitem')
    .filter({ hasText: 'Open actions' });
  const actionResponse = await director.request.get(`/api/actions?siteId=${siteId}`);
  expect(actionResponse.status()).toBe(200);
  const before = ((await actionResponse.json()) as unknown[]).length;
  await expect(openActions).toContainText(new RegExp(`Open actions${String(before)}(?!\\d)`));
  await overview
    .getByRole('listitem')
    .filter({ hasText: 'E2E AI action to accept' })
    .getByRole('button', { name: 'Accept: Action' })
    .click();
  await expect(overview.getByText('E2E AI action to accept')).toBeHidden();
  await expect(openActions).toContainText(new RegExp(`Open actions${String(before + 1)}(?!\\d)`));
  await director.getByRole('link', { name: 'Open items', exact: true }).click();
  await expect(director.getByText('E2E AI action to accept').first()).toBeVisible();

  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  const other = director
    .getByRole('link', { name: /^CLIENTA-/ })
    .filter({ hasNotText: 'CLIENTA-ES-MAD-001' })
    .first();
  const otherProject = await other.textContent();
  expect(otherProject).toBeTruthy();
  let release: () => void = () => undefined;
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requested: () => void = () => undefined;
  const pending = new Promise<void>((resolve) => {
    requested = resolve;
  });
  const pattern = `**/api/proposals?siteId=${siteId}`;
  await director.route(pattern, async (route) => {
    requested();
    await delayed;
    await route.fulfill({
      json: [
        {
          id: 'late-proposal',
          siteId,
          projectId: 'CLIENTA-ES-MAD-001',
          targetCommand: 'work.action.create',
          input: { title: 'E2E delayed proposal' },
          source: { kind: 'mail', ref: '<e2e-late@example.com>', label: 'Client A mail' },
          agent: 'E2E desk agent',
          proposedAt: '2026-12-18T12:00:00Z',
        },
      ],
    });
  });
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await pending;
  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Projects' }).click();
  await director.getByRole('link', { name: otherProject ?? '', exact: true }).click();
  const lateResponse = director.waitForResponse((response) =>
    response.url().endsWith(`/api/proposals?siteId=${siteId}`),
  );
  release();
  await lateResponse;
  await director.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
  await expect(director.getByText('E2E delayed proposal')).toBeHidden();
  await director.unroute(pattern);
});

test('Letter of commitment: a PM asks, the sponsor finds it in Decisions and accepts it (I3)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.letter.e2e@example.com', 'Person 62', ['pm']);
  await pm.goto('/projects');
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-001' }).click();
  await pm
    .getByRole('navigation', { name: 'Project sections' })
    .getByRole('link', { name: 'Commercial' })
    .click();
  const card = pm.getByRole('region', { name: /^Letter of commitment/ });
  await card.getByLabel('Where the letter is (file, message)').fill('Letter in 02_Commercial');
  await card.getByLabel('Client PO due on').fill('2099-01-15');
  await card.getByRole('button', { name: 'Ask the sponsor' }).click();
  await expect(card.getByText('Waits for the sponsor')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Accept the letter' })).toHaveCount(0);

  const sponsor = await join(browser, page, 'sponsor.letter.e2e@example.com', 'Person 63', ['sponsor']);
  await sponsor.goto('/proposals?tab=records');
  await expect(sponsor.getByText('Letter in 02_Commercial Thu 15 Jan 2099')).toBeVisible();
  await sponsor.goto(new URL(pm.url()).pathname);
  const same = sponsor.getByRole('region', { name: /^Letter of commitment/ });
  await same.getByRole('button', { name: 'Accept the letter' }).click();
  await expect(same.getByText('Accepted', { exact: true })).toBeVisible();
  await same.screenshot({ path: 'test-results/po-letter-en.png' });
});

test('Installation costs: a PM records an installer quote and invoice for a market; each store gets its share, R42 flags the store above quote (D-66)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const pm = await join(browser, page, 'pm.costs.e2e@example.com', 'Person 31', ['pm']);
  await pm.getByRole('link', { name: 'Commercial', exact: true }).click();
  await pm.getByRole('link', { name: 'Installation costs' }).click();
  await pm.getByLabel('Client', { exact: true }).selectOption({ label: 'Client A' });
  await pm.getByLabel('Market').selectOption('ES');
  // The installer job of CLIENTA-ES-MAD-001 (E12 test above): approved quote 320.00, invoice 336.00; the disputed
  // 400.00 invoice is not a cost.
  // Then the store's share of the client PO and what it leaves after the installer; "—" without a PO.
  await expect(
    pm.getByRole('row', {
      name: /^CLIENTA-ES-MAD-001 320\.00 336\.00 16\.00 above quote \(R42\) (?:(?:—|-?\d+\.\d\d) ){2}Done/,
    }),
  ).toBeVisible();

  const record = async (kind: 'Quote' | 'Invoice', reference: string, perSensor: string) => {
    await pm.getByLabel('Type', { exact: true }).selectOption({ label: kind });
    await pm.getByLabel('Installer').selectOption({ label: 'Installer Company 01' });
    await pm.getByLabel('Reference (number on the document)').fill(reference);
    await pm.getByLabel('Document date').fill('2026-12-01');
    await pm.getByLabel(/CLIENTA-ES-MAD-001 · /).check();
    await pm.getByLabel(/CLIENTA-ES-MAD-002 · /).check();
    if (kind === 'Invoice') {
      await pm.getByLabel('Quote it settles').selectOption({ index: 1 });
      await pm.getByLabel('Visit · CLIENTA-ES-MAD-002').selectOption({ label: 'Skipped' });
    }
    await pm.getByLabel('Store, line 1').selectOption({ label: 'CLIENTA-ES-MAD-001' });
    await pm.getByLabel('Description, line 1').fill('Mount a sensor');
    await pm.getByLabel('Quantity, line 1').fill('3');
    await pm.getByLabel('Unit price, line 1').fill(perSensor);
    await pm.getByRole('button', { name: 'Add line' }).click();
    await pm.getByLabel('Type, line 2').selectOption({ label: 'Travel' });
    await pm.getByLabel('Description, line 2').fill('Trip');
    await pm.getByLabel('Unit price, line 2').fill('50');
    await pm.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(pm.getByRole('cell', { name: new RegExp(`^${reference} · `) })).toBeVisible();
  };
  // Quote: store 1 = 300 + half of the 50 travel = 325 (+ 320 from its job); store 2 = 25.
  await pm.getByRole('button', { name: 'Record a quote or invoice' }).click();
  await record('Quote', 'Q-E2E-M1', '100');
  await expect(pm.getByRole('row', { name: /^CLIENTA-ES-MAD-001 645\.00/ })).toBeVisible();
  await expect(pm.getByRole('row', { name: /^CLIENTA-ES-MAD-002 25\.00/ })).toBeVisible();
  // Invoice: store 1 = 330 + 25 = 355 (+ 336 from its job) = 691 against 645 → R42; store 2 skipped, 25.
  await record('Invoice', 'INV-E2E-M1', '110');
  await expect(
    pm.getByRole('row', {
      name: /^CLIENTA-ES-MAD-001 645\.00 691\.00 46\.00 above quote \(R42\) (?:(?:—|-?\d+\.\d\d) ){2}Done/,
    }),
  ).toBeVisible();
  await expect(
    pm.getByRole('row', { name: /^CLIENTA-ES-MAD-002 25\.00 25\.00 0\.00 (?:(?:—|-?\d+\.\d\d) ){2}Skipped/ }),
  ).toBeVisible();
  // I2: a visited store is not compared with the plan any more.
  await expect(
    pm.getByRole('row', { name: /^CLIENTA-ES-MAD-001 .*Done (—|\w{3} \d+ \w{3})$/ }),
  ).toBeVisible();
  await pm.screenshot({ path: 'test-results/costs-plan-en.png', fullPage: true });
  // E12 AC2: the site page that goes with the installer's scope of work.
  await pm.getByRole('link', { name: 'CLIENTA-ES-MAD-002' }).first().click();
  await pm.getByRole('link', { name: 'Site page for the installer' }).click();
  await expect(
    pm.getByRole('heading', { name: 'Installation site page · CLIENTA-ES-MAD-002' }),
  ).toBeVisible();
  await expect(pm.getByRole('row', { name: /^City Madrid, Spain/ })).toBeVisible();
  // I10: no firewall list yet for the client in Spain: the PM chooses one here and the page shows its addresses.
  await pm.getByLabel('Firewall list for all stores of this client in ES').selectOption('Store · Region 1');
  await pm.screenshot({ path: 'test-results/installer-page-choice.png', fullPage: true });
  await pm.getByRole('button', { name: 'Use this list' }).click();
  await expect(pm.getByRole('row', { name: 'data.example.com (192.0.2.10) Ports 443, 1883' })).toBeVisible();
  await expect(pm.getByRole('button', { name: 'Use this list' })).toHaveCount(0);
  await pm.emulateMedia({ media: 'print' });
  await expect(pm.getByRole('button', { name: 'Print / save as PDF' })).toBeHidden();
  await pm.screenshot({ path: 'test-results/installer-page-print.png', fullPage: true });
});

test('Proposals: an AI-proposed client PO waits under Records to confirm, links to its store and is confirmed there (issue 295)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.inbox.e2e@example.com', 'Person 41', ['director']);
  const sites = (await (await director.request.get('/api/sites')).json()) as {
    id: string;
    projectId: string;
  }[];
  const siteId = sites.find((s) => s.projectId === 'CLIENTC-PT-LIS-003')?.id ?? '';
  const made = await director.request.post('/api/agent-tokens', {
    data: { name: 'E2E inbox agent', days: 1 },
  });
  const { token } = (await made.json()) as { token: string };
  for (const reference of ['PO-E2E-INBOX', 'PO-E2E-BATCH-1', 'PO-E2E-BATCH-2', 'PO-E2E-WRONG']) {
    const call = await director.request.post('/mcp', {
      headers: {
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
        cookie: '',
      },
      data: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'commercial_record_propose',
          arguments: {
            siteId,
            kind: 'client_po',
            reference,
            recordDate: '2026-12-01',
            sourceRef: 'Message 0041',
          },
        },
      },
    });
    expect(((await call.json()) as { result?: { isError?: boolean } }).result?.isError).not.toBe(true);
  }

  const shipment = { carrier: 'DHL', awb: 'AWB-E2E-WRONG', countryCode: 'PT', consignee: 'Reception' };
  const sent = await director.request.post('/api/shipments', { data: { ...shipment, items: [{ siteId }] } });
  expect(sent.ok()).toBeTruthy();

  await director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Decisions' }).click();
  await expect(director.getByRole('heading', { level: 1, name: 'Decisions' })).toBeVisible();
  await director
    .getByRole('navigation', { name: 'Decision sections' })
    .getByRole('link', { name: /^Records to confirm/ })
    .click();
  const list = director.getByRole('table', { name: 'Records to confirm' });
  await expect(list).toContainText('Client PO');
  const row = list.getByRole('row').filter({ hasText: 'PO-E2E-INBOX' });
  // The amount decides: the reader sees it, or sees that it is missing (audit of 25 Dec).
  await expect(row).toContainText('No amount');
  await expect(row).toContainText('Message 0041');
  await director.screenshot({ path: 'test-results/proposals-page-en.png', fullPage: true });
  await row.getByRole('link', { name: 'CLIENTC-PT-LIS-003' }).click();
  await expect(director).toHaveURL(/\/commercial$/);
  await director.goBack();
  // Undo first: nothing was recorded. A second press after a confirm does not reach the next record.
  await row.getByRole('button', { name: 'Confirm: PO-E2E-INBOX' }).click();
  await row.getByRole('button', { name: 'Undo: PO-E2E-INBOX' }).click();
  await row.getByRole('button', { name: 'Confirm: PO-E2E-INBOX' }).dblclick();
  await expect(row.getByRole('button', { name: 'Confirmed' })).toBeDisabled();
  await director.screenshot({ path: 'test-results/records-undo-en.png', fullPage: true });
  await expect(list.getByRole('button', { name: 'Confirm: PO-E2E-BATCH-1' })).toBeEnabled();
  await expect(row).toBeHidden({ timeout: 15_000 });
  // Vlad, 24 Dec: a wrong record is refused here, with a reason.
  const wrong = list.getByRole('row').filter({ hasText: 'PO-E2E-WRONG' });
  await wrong.getByRole('button', { name: /^Reject/ }).click();
  await expect(director.getByRole('button', { name: 'Reject records' })).toBeDisabled();
  await director.getByLabel('Reason to reject').fill('Not our PO');
  await director.screenshot({ path: 'test-results/records-reject-en.png' });
  await director.getByRole('button', { name: 'Reject records' }).click();
  await expect(wrong).toBeHidden();
  // The same for another kind: a shipment nobody confirmed.
  await director.getByRole('button', { name: 'Reject: AWB-E2E-WRONG' }).click();
  await director.getByLabel('Reason to reject').fill('Another store');
  await director.getByRole('button', { name: 'Reject records' }).click();
  await expect(list.getByRole('row').filter({ hasText: 'AWB-E2E-WRONG' })).toBeHidden();
  // Vlad, 23 Dec: several at once; the title and the menu count them.
  const waiting = async () =>
    Number(/\d+/.exec(await director.getByRole('heading', { level: 1 }).locator('..').innerText())?.[0]);
  const before = await waiting();
  expect(before).toBeGreaterThanOrEqual(2);
  await director.getByRole('checkbox', { name: /PO-E2E-BATCH-1/ }).check();
  await director.getByRole('checkbox', { name: /PO-E2E-BATCH-2/ }).check();
  await director.screenshot({ path: 'test-results/records-batch-en.png', fullPage: true });
  await director.getByRole('button', { name: 'Confirm selected' }).click();
  await expect(list.getByRole('row').filter({ hasText: 'PO-E2E-BATCH' })).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(waiting).toBe(before - 2);
  const inMenu = director.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Decisions/ });
  await expect(inMenu).toHaveText(before > 2 ? new RegExp(`${String(before - 2)}$`) : /^Decisions$/);
  await director
    .getByRole('navigation', { name: 'Decision sections' })
    .getByRole('link', { name: /^Decided/ })
    .click();
  const done = director.getByRole('row', { name: /PO-E2E-INBOX/ });
  await expect(done).toContainText('Confirmed');
  await expect(done).toContainText('Person 41');
  await expect(director.getByRole('row', { name: /PO-E2E-WRONG/ })).toContainText('Not our PO');
  await expect(director.getByRole('row', { name: /AWB-E2E-WRONG/ })).toContainText('Another store');
  await director.screenshot({ path: 'test-results/decided-en.png', fullPage: true });

  // I12 (D-58): a question with options goes to the person who decides, and stays with its answer.
  await director
    .getByRole('navigation', { name: 'Decision sections' })
    .getByRole('link', { name: /^Questions/ })
    .click();
  await expect(director.getByText('No question waits for a decision.')).toBeVisible();
  await director.getByLabel('Question').fill('Go on without the PO?');
  await director.getByLabel('Options, one per line (2 to 6)').fill('Yes\nNo');
  await director.getByLabel('Who decides').selectOption({ label: 'Person 41' });
  await director.getByLabel('Decide by').fill('2030-01-15');
  await director.getByRole('button', { name: 'Ask for a decision' }).click();
  const question = director.getByRole('region', { name: 'Go on without the PO?' });
  await expect(question).toContainText('You decide');
  await director.screenshot({ path: 'test-results/questions-en.png', fullPage: true });
  await director.goto('/');
  await director
    .getByRole('link', { name: /^Questions that wait for your decision: 1, past their day: 0/ })
    .click();
  await question.getByLabel('No', { exact: true }).check();
  await question.getByLabel('Reason').fill('Wait for the order');
  await question.getByRole('button', { name: 'Decide' }).click();
  await expect(
    director.getByRole('region', { name: 'Decided and withdrawn' }).getByRole('listitem'),
  ).toContainText('Wait for the order');
});

test('Top-bar search finds a project by part of its ID and opens it (Vlad, 22 Dec)', async ({ page }) => {
  await signInWithPassword(page);
  const box = page.getByRole('combobox', { name: 'Search' });
  await box.fill('mad 002');
  const results = page.getByRole('listbox', { name: 'Search results' });
  await expect(results.getByRole('option')).toContainText(['Project CLIENTA-ES-MAD-002']);
  await page.screenshot({ path: 'test-results/search-en.png' });
  await box.press('Enter');
  await expect(page).toHaveURL(/\/sites\/[^/]+\/overview$/);
  await box.fill('zzzz-nothing');
  await expect(results).toContainText('Nothing found.');
});

test('Admin ends the access of a person at once and gives it back (ADR-002)', async ({ page, browser }) => {
  await signInWithPassword(page);
  const leaving = await join(browser, page, 'leaving.e2e@example.com', 'Person 65', ['pm']);
  await page.goto('/admin');
  const users = page.getByRole('region', { name: 'Users and roles' });
  await users.getByRole('button', { name: 'Change: Person 65' }).click();
  await users.getByRole('button', { name: 'End access: Person 65' }).click();
  await users.getByLabel('Reason').fill('Left the company');
  await users.getByRole('button', { name: 'End access now' }).click();
  const ended = users.getByRole('listitem').filter({ hasText: 'Person 65' });
  await expect(ended).toBeVisible();
  await page.screenshot({ path: 'test-results/access-ended-en.png', fullPage: true });
  await leaving.goto('/projects');
  await expect(leaving.getByLabel('Password')).toBeVisible();
  await ended.getByRole('button', { name: 'Restore access: Person 65' }).click();
  await users.getByLabel('Reason').fill('Ended by mistake');
  await users.getByRole('button', { name: 'Restore access now' }).click();
  await expect(users.getByRole('row').filter({ hasText: 'Person 65' })).toBeVisible();
});

test('A client and a store are added by hand; the store gets its Project ID (E1)', async ({ page }) => {
  await signInWithPassword(page);
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Add a store' }).click();
  await page.getByText('The client is new').click();
  await page.getByLabel('Client name').fill('Client N');
  await page.getByLabel('Client code').fill('clientn');
  await page.getByRole('button', { name: 'Add client' }).click();
  await expect(page.getByLabel('Client of the store').locator('option:checked')).toHaveText(
    'CLIENTN — Client N',
  );
  await page.getByLabel('Programme', { exact: true }).selectOption({ label: 'New programme…' });
  await page.getByLabel('Programme name').fill('Programme One');
  await page.getByLabel('Store name').fill('Store Porto');
  await page.getByLabel('Country code').fill('pt');
  await page.getByLabel('City', { exact: true }).fill('Porto');
  await page.getByLabel('City code').fill('opo');
  await expect(page.getByText(/^Project ID: CLIENTN-PT-OPO-…/)).toBeVisible();
  await page.screenshot({ path: 'test-results/new-store-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Add store' }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByText('CLIENTN-PT-OPO-001').first()).toBeVisible();
  await page.getByRole('button', { name: 'Change: Store standard' }).click();
  await page.getByLabel('Store standard', { exact: true }).selectOption('L');
  await page.getByRole('button', { name: 'Save standard' }).click();
  await expect(page.getByText('Standard L').first()).toBeVisible();
});

test('Partners: a company gets the next letter of a client; its name stays with staff (E1 AC4)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Partners' }).click();
  const card = page.getByRole('region', { name: 'Partner companies' });
  await card.getByRole('button', { name: 'Add a partner company' }).click();
  await card.getByLabel('Company name').fill('Installer Company Nine');
  await card.getByLabel('Country (two letters)').fill('pt');
  await card.getByRole('button', { name: 'Add partner' }).click();
  await card.getByRole('button', { name: 'Give a partner a letter for a client' }).click();
  await card
    .getByLabel('Partner', { exact: true })
    .selectOption({ label: 'Installer Company Nine (Portugal)' });
  await card.getByLabel('Works for the client').selectOption({ label: 'CLIENTN — Client N' });
  await card.getByRole('button', { name: 'Give the next letter' }).click();
  await expect(
    card.getByRole('row', { name: /^Installer Company Nine Portugal — Not asked yet CLIENTN: Partner A$/ }),
  ).toBeVisible();
  await card.getByRole('button', { name: 'Languages of an installer' }).click();
  await card.getByLabel('Installer', { exact: true }).selectOption({ label: 'Installer Company Nine' });
  await card.getByLabel('Languages on site').fill('PT, en');
  await card.getByRole('button', { name: 'Save languages' }).click();
  await expect(
    card.getByRole('row', { name: /^Installer Company Nine Portugal — English, Portuguese / }),
  ).toBeVisible();
  await card.getByRole('button', { name: 'Countries of an installer' }).click();
  await card.getByLabel('Installer', { exact: true }).selectOption({ label: 'Installer Company Nine' });
  await card.getByLabel('Also works in').fill('es, ee lt');
  await card.getByRole('button', { name: 'Save countries' }).click();
  await expect(
    card.getByRole('row', {
      name: /^Installer Company Nine Portugal Estonia, Spain, Lithuania English, Portuguese /,
    }),
  ).toBeVisible();
  await page.screenshot({ path: 'test-results/partners-en.png', fullPage: true });
});

test('Somebody leaves: a director records it and hands everything over in one step (D-34 C8)', async ({
  page,
  browser,
}) => {
  await signInWithPassword(page);
  const director = await join(browser, page, 'director.leaving@example.com', 'Person 66', ['director']);
  await join(browser, page, 'leaver.e2e@example.com', 'Person 67', ['pm']);
  await join(browser, page, 'stayer.e2e@example.com', 'Person 68', ['pm']);
  await director.goto('/projects');
  await director.getByRole('link', { name: 'CLIENTA-ES-MAD-002', exact: true }).first().click();
  await expect(director).toHaveURL(/\/overview$/);
  await director.getByRole('button', { name: 'Change: Project manager' }).click();
  const pm = director.getByLabel('Project manager', { exact: true });
  await pm.selectOption({ label: 'Person 67' });
  await director.getByRole('button', { name: 'Save project manager' }).click();
  await expect(director.getByText(/Person 67/).first()).toBeVisible();
  await director.goto('/admin');
  const card = director.getByRole('region', { name: 'Somebody leaves' });
  await card.getByText('Record who is leaving').click();
  await card.getByLabel('Who is leaving').selectOption({ label: 'Person 67' });
  await card.getByLabel('Last day').fill('2027-01-29');
  await card.getByLabel('Who takes over').selectOption({ label: 'Person 68' });
  await card.getByRole('button', { name: 'Save who is leaving' }).click();
  await expect(card.getByText('Still owns: actions 0, stores 1, cases 0, work items 0')).toBeVisible();
  await director.screenshot({ path: 'test-results/leaving-en.png', fullPage: true });
  await card.getByRole('button', { name: 'Hand over everything: Person 67' }).click();
  await expect(card.getByText('Nothing left to hand over.')).toBeVisible();
});

test('A person is invited by link, and a director names the PM of a store (Vlad, 22 Dec)', async ({
  page,
}) => {
  await signInWithPassword(page);
  await page.goto('/admin');
  const users = page.getByRole('region', { name: 'Users and roles' });
  await users.getByRole('button', { name: 'Invite a person' }).click();
  const invite = users.getByRole('complementary', { name: 'Invite a person' });
  await invite.getByLabel('Email').fill('new.pm@example.com');
  await invite.getByRole('button', { name: 'Create invitation link' }).click();
  await expect(invite.getByTestId('invite-link')).toContainText('/accept-invitation#');
  await page.screenshot({ path: 'test-results/invite-en.png' });
  const me = users.getByRole('row').filter({ hasText: process.env.OCS_E2E_ADMIN_EMAIL ?? '' });
  await me.getByRole('button', { name: /^Change/ }).click();
  const form = users.getByRole('complementary');
  const director = form.getByRole('checkbox', { name: 'Delivery Director' });
  const save = form.getByRole('button', { name: /^Save roles/ });
  await director.check();
  await save.click();
  await expect(save).toBeDisabled();
  await page.goto('/projects');
  await page.getByRole('link', { name: 'CLIENTA-ES-MAD-002', exact: true }).first().click();
  await expect(page).toHaveURL(/\/overview$/);
  const settings = page.url();
  const line = (name: string) =>
    page.getByRole('list', { name: 'Settings' }).getByRole('listitem').filter({ hasText: name });
  const change = (name: string) => page.getByRole('button', { name: `Change: ${name}` }).click();
  await change('Project manager');
  const pm = page.getByLabel('Project manager', { exact: true });
  await pm.selectOption({ label: 'Person 01' });
  await page.getByRole('button', { name: 'Save project manager' }).click();
  await expect(pm).toBeHidden();
  await expect(line('Project manager').first()).toContainText('Person 01');
  await page.screenshot({ path: 'test-results/assign-pm-en.png' });
  // D-98: the store has an engineer too.
  await change('Engineer');
  await page.getByLabel('Engineer', { exact: true }).selectOption({ label: 'Person 01' });
  await page.screenshot({ path: 'test-results/store-settings-en.png' });
  await page.getByRole('button', { name: 'Save engineer' }).click();
  await expect(line('Engineer')).toContainText('Person 01');
  await page.reload();
  await expect(line('Project manager').first()).toContainText('Person 01');
  // D-89: another PM beside the main one, on and off again.
  await change('Added project managers');
  const added = page.getByLabel('Added project managers', { exact: true });
  await added.selectOption({ index: 1 });
  const other = await added.locator('option:checked').innerText();
  await page.getByRole('button', { name: 'Add project manager', exact: true }).click();
  await expect(page.locator('.ocs-store')).toContainText(`Person 01, ${other}`);
  await change('Added project managers');
  await page.getByRole('button', { name: `Take off: ${other}` }).click();
  await expect(page.locator('.ocs-store')).not.toContainText(other);
  // D-69 (3): on hold needs a reason; the store leaves the list for its own view, and comes back when opened again.
  const storeStatus = page.getByLabel('Store status', { exact: true });
  const saveStatus = page.getByRole('button', { name: 'Save store status' });
  await change('Store status');
  await storeStatus.selectOption({ label: 'On hold' });
  await saveStatus.click();
  await expect(page.getByText('Type a reason.')).toBeVisible();
  await page.getByLabel('Reason', { exact: true }).fill('Client moved the opening');
  await saveStatus.click();
  await expect(line('Store status')).toContainText('On hold: Client moved the opening');
  await expect(page.locator('.ocs-store')).toContainText('Client moved the opening');
  await page.screenshot({ path: 'test-results/store-on-hold-en.png', fullPage: true });
  await page.goto('/projects');
  const held = page.getByRole('row').filter({ hasText: 'CLIENTA-ES-MAD-002' });
  await expect(page.getByRole('row').filter({ hasText: 'CLIENTA-ES-MAD-001' })).toBeVisible();
  await expect(held).toBeHidden();
  await page.getByRole('link', { name: /^On hold, closed 1$/ }).click();
  await expect(held).toContainText('On hold');
  await page.goto(settings);
  await change('Store status');
  await storeStatus.selectOption({ label: 'Open' });
  await saveStatus.click();
  await expect(line('Store status')).not.toContainText('Client moved the opening');
  // D-69 (2): the next step is a task with an owner and a date; a director or PM may choose another one.
  await page.goto(settings.replace(/overview$/, 'open'));
  for (const title of ['Book the crew', 'Order the ladder']) {
    await page.getByLabel('Task', { exact: true }).fill(title);
    await page.getByLabel('Due date', { exact: true }).fill('2027-03-01');
    if (title === 'Order the ladder') await page.getByLabel("Make it the store's next step").check();
    await page.getByRole('button', { name: 'Create task' }).click();
    await expect(page.getByRole('button', { name: `Done: ${title}` })).toBeVisible();
  }
  await expect(page.locator('.ocs-store')).toContainText('Order the ladder');
  await page.getByRole('button', { name: 'Make next step: Book the crew' }).click();
  await expect(page.locator('.ocs-store')).toContainText('Book the crew');
  await page.screenshot({ path: 'test-results/store-next-step-en.png', fullPage: true });
  await page.goto('/projects');
  await expect(held).toContainText('Book the crew');
  // D-65 (2): a platform ticket is linked to a store by a person, and shows on the store.
  await page.goto('/cases');
  await page.getByRole('link', { name: 'Platform tickets', exact: true }).click();
  await page.getByRole('link', { name: '9001', exact: true }).click();
  await page.getByLabel('Client', { exact: true }).selectOption({ label: 'Client A' });
  await page.getByLabel('Country', { exact: true }).selectOption({ label: 'Spain' });
  const store = page.getByLabel('Store', { exact: true });
  await store.selectOption({ label: await store.locator('option', { hasText: 'MAD-002' }).innerText() });
  await page.getByRole('button', { name: 'Link ticket' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove link: CLIENTA-ES-MAD-002' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '9002' })).toContainText('Probably Client A');
  await page.screenshot({ path: 'test-results/tickets-en.png', fullPage: true });
  await page.goto(settings.replace(/overview$/, 'open'));
  await expect(page.getByRole('link', { name: '9001 Counts lower than expected' })).toBeVisible();
  // One PM for every store shown: those with a PM are kept (Vlad, 22 Dec).
  await page.goto('/projects');
  await page.getByRole('checkbox', { name: 'Select all' }).check();
  const bulk = page.getByRole('region', { name: 'Selected rows' });
  await bulk.getByLabel('Project manager', { exact: true }).selectOption({ label: 'Person 01' });
  await bulk.getByRole('button', { name: /^Assign to [1-9]\d* projects$/ }).click();
  await expect(bulk.getByText(/^Assigned: [1-9]\d*\. Left as they were: [1-9]\d*\.$/)).toBeVisible();
  await expect(bulk.getByRole('button', { name: 'Assign to 0 projects' })).toBeDisabled();
  await bulk.getByLabel('Project manager', { exact: true }).selectOption({ index: 2 });
  await bulk.getByRole('button', { name: /^Add beside the main one: [1-9]\d* projects$/ }).click();
  await bulk.getByRole('button', { name: /^Take off as added: [1-9]\d* projects$/ }).click();
  await expect(bulk.getByRole('button', { name: /^Take off as added/ })).toHaveCount(0);
  // D-98: the same person as the engineer of the chosen stores.
  await bulk.getByRole('button', { name: /^As engineer: [1-9]\d* projects$/ }).click();
  await expect(bulk.getByRole('button', { name: 'As engineer: 0 projects' })).toBeDisabled();
  await page.screenshot({ path: 'test-results/assign-pm-bulk-en.png', fullPage: true });
  // D-98: a client that approves every calibration in its own system first.
  await page.goto('/projects?view=calibration');
  await page.getByText(/^Clients that approve every calibration first: \d+$/).click();
  await page.getByRole('checkbox', { name: /^CLIENTC — / }).click();
  await expect(page.getByText('Clients that approve every calibration first: 1')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: /^CLIENTC — / })).toBeChecked();
  await page.screenshot({ path: 'test-results/calibration-clients-en.png' });
  await page.goto('/projects');
  // Cameras already up: "installed" with the steps missed before it, on a store made for this.
  const clients = (await (await page.request.get('/api/clients')).json()) as {
    id: string;
    shortCode: string;
  }[];
  const made = await page.request.post('/api/sites', {
    data: {
      clientId: clients.find((c) => c.shortCode === 'CLIENTA')?.id,
      ...{ countryCode: 'JP', cityCode: 'TYO', cityName: 'Tokyo', name: 'Store is up', standard: 'S' },
    },
  });
  expect(made.status()).toBe(201);
  await page.goto('/projects?country=JP');
  await page.getByRole('checkbox', { name: 'Select all' }).check();
  await bulk.getByRole('button', { name: 'Mark as installed: 1' }).click();
  await page.getByLabel('Day of installation').fill('2026-12-01');
  await page.getByLabel('Confirmed by').selectOption({ label: 'E-mail' });
  await page.getByLabel('Evidence', { exact: true }).fill('Letter of 1 Dec');
  await page.getByRole('button', { name: 'Record installed: 1' }).click();
  await expect(page.getByText('Recorded: 1.')).toBeVisible();
  // The store has left To install, so there is nothing more to mark.
  await expect(bulk.getByRole('button', { name: 'Mark as installed: 1' })).toHaveCount(0);
  // An installed store opens with what is left until it is paid (visual audit of 25 Dec).
  await page.goto('/projects?view=all');
  await page.getByRole('link', { name: 'Store is up', exact: true }).first().click();
  const left = page.getByRole('list', { name: 'What is left' }).getByRole('listitem');
  await expect(left).toHaveCount(5);
  await expect(left.first()).toContainText('Tue 1 Dec');
  await expect(left.nth(1)).toContainText('Needs the DPIA');
  await expect(left.filter({ has: page.getByRole('link') })).toContainText('Accepted by the client');
  await page.screenshot({ path: 'test-results/store-installed-en.png', fullPage: true });
  await page.goto('/admin');
  await me.getByRole('button', { name: /^Change/ }).click();
  await director.uncheck();
  await save.click();
  await expect(save).toBeDisabled();
  await page.goto(settings);
  await expect(line('Project manager').first()).toContainText('Person 01');
  await expect(page.getByRole('button', { name: 'Change: Project manager' })).toHaveCount(0);
});

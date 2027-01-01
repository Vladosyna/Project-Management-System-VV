// MI-5 (D-37 decisions 1 and 3, D-70, D-73): the market's page in a browser, from the link to "fill for all open stores".
// The market link is switched off on the server until its security review, so the page's /api/market calls go to
// a second, test-only API on the same database (apps/api market-server.ts). Runs after smoke.spec (one worker, by name).
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { expect, test } from '@playwright/test';
import { createMarketLink, createTemplate, openRequest } from '@ocs/core/forms';
import { saveNetwork, setClientNetwork } from '@ocs/core/devices';
import { createClient, createSite } from '@ocs/core/org';
import { createRuntime, type Runtime } from '@ocs/core/runtime';
import { aStaffActor } from '@ocs/testing';
import { inviteUser } from '@ocs/core/identity';
import { acceptInvite } from '../accept-invite.ts';
import { MARKET_API_PORT } from '../playwright.config.ts';

const director = aStaffActor({ roles: ['director'] });
let rt: Runtime;
let token = '';
let lisbon = '';

test.beforeAll(async () => {
  const databaseUrl = process.env.OCS_E2E_DATABASE_URL ?? '';
  rt = createRuntime({
    databaseUrl,
    auth: { secret: randomBytes(32).toString('hex'), baseURL: 'http://localhost' },
  });
  const client = { shortCode: 'CLIENTM', name: 'Client M' };
  const { id: clientId } = await rt.kernel.execute(createClient, director, client, 'test');
  const field = { section: 'A4', labelZh: '问题', requirement: 'required', answeredBy: 'market' };
  const fields = [
    { ...field, key: 'network_contact_name', labelEn: 'Network contact', type: 'text' },
    { ...field, key: 'opening_hours', labelEn: 'Opening hours', type: 'text' },
    { ...field, key: 'photos', labelEn: 'Photos of the entrance', type: 'attachment_slot' },
    { ...field, key: 'ladder', labelEn: 'Ladder', type: 'checklist_item', dueOffset: 'd_minus_2' },
  ];
  const template = { name: 'Store form', version: 1, clientId, fields };
  const { id: templateId } = await rt.kernel.execute(createTemplate, director, template, 'test');
  for (const [cityCode, cityName] of [
    ['LIS', 'Lisbon'],
    ['OPO', 'Porto'],
  ]) {
    const site = { clientId, countryCode: 'PT', cityCode, cityName, name: `Store ${String(cityCode)}` };
    const { id: siteId } = await rt.kernel.execute(createSite, director, { ...site, standard: 'S' }, 'test');
    if (cityCode === 'LIS') lisbon = siteId;
    await rt.kernel.execute(openRequest, director, { siteId, templateId }, 'test');
  }
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  const link = { clientId, countryCode: 'PT', lastDay, emailDomains: ['example.test'] };
  // I10 (D-87): documentation addresses only.
  const list = { platform: 'store', region: 'Region 1' };
  const line = { purpose: 'data', hosts: ['data.example.com'], ip: '192.0.2.10', ports: [443, 1883] };
  await rt.kernel.execute(saveNetwork, director, { ...list, lines: [line] }, 'test');
  await rt.kernel.execute(setClientNetwork, director, { ...list, clientId, countryCode: 'PT' }, 'test');
  ({ token } = await rt.kernel.execute(createMarketLink, director, link, 'test'));
});
test.afterAll(async () => {
  await rt.close();
});

test('while the market link is switched off, the page opens nothing', async ({ page }) => {
  await page.goto(`/market#${token}`);
  await page.getByLabel('Your name').fill('Person 01');
  await page.getByLabel('Work e-mail').fill('person01@example.test');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByText('This link is not open.', { exact: false })).toBeVisible();
});

test('a person of the market signs in with a code, fills a store and then all open stores', async ({
  page,
}) => {
  await page.route('**/api/market/**', async (route) => {
    const url = new URL(route.request().url());
    url.port = String(MARKET_API_PORT);
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await page.goto(`/market#${token}`);
  await page.getByLabel('Your name').fill('Person 01');
  await page.getByLabel('Work e-mail').fill('person01@example.test');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(page.getByLabel('Code from the e-mail')).toBeVisible(); // the code has been sent
  const codes = await readFile(process.env.OCS_E2E_CODES_FILE ?? '', 'utf8');
  await page.getByLabel('Code from the e-mail').fill(codes.trim());
  await page.getByRole('button', { name: 'Open the forms' }).click();

  await expect(page.getByRole('heading', { name: 'All stores' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'All stores' }).getByRole('row')).toHaveCount(3);
  // I10: what the store's firewall must open, for the market's IT; it stays under each store's form.
  const firewall = page.getByRole('table', { name: 'For your IT: outgoing connections to allow' });
  await expect(firewall.getByRole('row').last()).toContainText(
    /data\.example\.com.*192\.0\.2\.10.*443, 1883/,
  );
  await expect(page.getByRole('row').filter({ hasText: 'Lisbon' })).toContainText('0 of 4');
  await page.screenshot({ path: 'test-results/market-all-en.png', fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/market-all-phone-en.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole('button', { name: 'Store LIS' }).click();
  await expect(firewall).toBeVisible();
  await page.getByLabel(/^Network contact/).fill('Person 02');
  await page.getByLabel(/^Network contact/).press('Tab');
  await page.getByRole('button', { name: 'Fill for all open stores (1)' }).click();
  await expect(page.getByRole('checkbox', { name: 'Store OPO · Porto' })).toBeChecked();
  await page.screenshot({ path: 'test-results/market-store-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Fill (1)' }).click();
  await expect(page.getByText('Stores filled: 1.')).toBeVisible();

  // D-70 (2): the market cannot decide alone that an item does not block.
  await page.getByLabel(/^Ladder/).selectOption({ label: 'Will be done later, does not block' });
  await page.getByLabel('Done by').fill('2027-01-15');
  await page.getByRole('button', { name: 'Save item' }).click();
  await expect(page.getByText('Blocks until a Vionvision PM agrees')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Agree: does not block' })).toHaveCount(0);

  // R38: a file that comes later is promised for a day.
  await page.getByLabel(/^Photos of the entrance/).selectOption({ label: 'To be provided' });
  await page.getByLabel('Will be sent by').fill('2027-01-12');
  const kept = page.waitForResponse(
    (r) => r.ok() && (r.request().postData() ?? '').includes('"on":"2027-01-12"'),
  );
  await page.getByLabel('Will be sent by').blur(); // Tab only moves between day, month and year
  await kept;
  await page.screenshot({ path: 'test-results/market-promised-en.png', fullPage: true });

  // Photos and files under their question: several at once, a refused one is named, a wrong one is taken back.
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const file = (name: string, more = name) => ({
    name,
    mimeType: 'image/jpeg',
    buffer: Buffer.concat([jpeg, Buffer.from(more)]),
  });
  const photos = page.getByLabel('Add photos or files: Photos of the entrance').and(page.locator('input'));
  await photos.setInputFiles([
    file('entrance.jpg'),
    file('wrong store.jpg'),
    file('infected.jpg', 'VIRUS'),
    { name: 'program.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('MZ') },
  ]);
  await expect(page.getByText('infected.jpg: the virus scan refused this file.')).toBeVisible();
  await expect(page.getByText('program.jpg: this type is not accepted.', { exact: false })).toBeVisible();
  await expect(page.getByLabel(/^Photos of the entrance/)).toHaveValue('included');
  await expect(page.getByLabel('Will be sent by')).toHaveCount(0);
  await page.getByRole('button', { name: 'Take back: wrong store.jpg' }).click();
  await expect(page.getByText('wrong store.jpg')).toHaveCount(0);
  await expect(page.getByText('entrance.jpg')).toBeVisible();
  await page.screenshot({ path: 'test-results/market-files-en.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: 'test-results/market-files-phone-en.png', fullPage: true });
  await page.setViewportSize({ width: 1280, height: 720 });

  // MI-6: submitting waits for the required answers; a change after it is recorded; a comment goes with the question.
  const submit = page.getByRole('button', { name: 'Submit the form' });
  await expect(submit).toBeDisabled();
  await expect(page.getByText('Before you can submit, answer: Opening hours')).toBeVisible();
  // The reload after this answer comes back last of all, after the form is submitted: it must not undo what is newer.
  let late: Promise<void> | undefined;
  await page.route(
    '**/api/market/forms/all',
    async (route) => {
      const response = await route.fetch();
      late = page.waitForTimeout(4000).then(() => route.fulfill({ response }));
      await late;
    },
    { times: 1 },
  );
  await page.getByLabel(/^Opening hours/).fill('9 to 18');
  await page.getByLabel(/^Opening hours/).press('Tab');
  await page.getByRole('button', { name: 'Comment: Opening hours' }).click();
  await page.getByRole('textbox', { name: 'Comment', exact: true }).fill('Shorter on holidays');
  await page.getByRole('button', { name: 'Add comment' }).click();
  await expect(page.getByText('Shorter on holidays')).toBeVisible();
  await submit.click();
  await expect(page.getByText('Submitted. Vionvision is reviewing it.', { exact: false })).toBeVisible();
  await late;
  await expect(page.getByText('Submitted. Vionvision is reviewing it.', { exact: false })).toBeVisible();
  await page.getByLabel('Why does it change? (optional)').fill('New winter hours');
  await page.getByLabel(/^Opening hours/).fill('10 to 18');
  await page.getByLabel(/^Opening hours/).press('Tab');
  await expect(page.getByText('Submitted, then changed.', { exact: false })).toBeVisible();
  await page.screenshot({ path: 'test-results/market-submitted-en.png', fullPage: true });

  await page.getByRole('button', { name: 'All stores' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Porto' })).toContainText('1 of 4');

  // A store missing from the list is proposed; the second time it is refused as known.
  for (const outcome of ['Waiting for Vionvision', 'This store is in the list or proposed already.']) {
    await page.getByRole('button', { name: 'Add a store' }).click();
    await page.getByLabel('Store name').fill('Store Braga');
    await page.getByLabel('City', { exact: true }).fill('Braga');
    await page.getByRole('button', { name: 'Propose the store' }).click();
    await expect(page.getByText(outcome)).toBeVisible();
  }
  await page.screenshot({ path: 'test-results/market-add-store-en.png', fullPage: true });
  // The cookie opens nothing of the staff.
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});

test('a director opens the photo the market sent and confirms it (D-46)', async ({ page }) => {
  const invite = { email: 'director.files.e2e@example.com', roles: ['director'] };
  const { token: invitation } = await rt.kernel.execute(inviteUser, director, invite, 'test');
  await page.goto(`/accept-invitation#${invitation}`);
  await acceptInvite(page, 'Person 41', randomBytes(12).toString('hex'));
  await page.goto(`/sites/${lisbon}/forms`);
  const opened = page.waitForEvent('popup');
  await page.getByRole('link', { name: 'entrance.jpg' }).click();
  await (await opened).close();
  await expect(page.getByText('From the market, to confirm')).toBeVisible();
  await page.screenshot({ path: 'test-results/market-files-staff-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Confirm: entrance.jpg' }).click();
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();

  // MI-6: the PM sees what changed and why, and returns the form with what to fix.
  await page.getByText('Submissions and changes (2)').click();
  await expect(page.getByText('Opening hours: 9 to 18 → 10 to 18 · reason: New winter hours')).toBeVisible();
  await expect(page.getByText('What the installer was told: Opening hours')).toBeVisible(); // R43
  const book = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Excel file of all stores' }).click();
  expect((await book).suggestedFilename()).toMatch(/^CLIENTM-PT-forms-.*\.xlsx$/);
  await page.screenshot({ path: 'test-results/market-workbook-en.png', fullPage: true });
  // A market without the link fills in the same file: compared first, saved when a person says so.
  const xlsx = createRequire(new URL('../../../apps/api/package.json', import.meta.url));
  type Write = (rows: string[][], options: { sheet: string }) => { toBuffer: () => Promise<Buffer> };
  const { default: write } = (await import(xlsx.resolve('write-excel-file/node'))) as { default: Write };
  const head = ['Project ID', 'Store', 'City', 'Submission', 'Network contact', 'Opening hours', 'Ladder'];
  const rows = [
    ['CLIENTM-PT-LIS-001', '', '', 'R2', 'Person 03', '10 to 18', 'soon'],
    ['CLIENTM-PT-OPO-001', '', '', 'Not submitted', '', '8 to 20', ''],
  ];
  const buffer = await write([head, ...rows], { sheet: '1 Store form v1' }).toBuffer();
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  await page
    .getByLabel('Load a filled Excel file', { exact: true })
    .and(page.locator('input'))
    .setInputFiles({ name: 'market.xlsx', mimeType, buffer });
  const comparison = page.getByRole('region', { name: 'What market.xlsx would change' });
  await expect(
    comparison.getByRole('checkbox', { name: 'Network contact: Person 02 → Person 03' }),
  ).toBeChecked();
  await expect(comparison.getByText('Opening hours: 10 to 18', { exact: false })).toHaveCount(0);
  await expect(comparison.getByText('Ladder · soon', { exact: false })).toBeVisible();
  await comparison.getByRole('checkbox', { name: /^Network contact/ }).uncheck();
  await comparison.screenshot({ path: 'test-results/market-workbook-compare-en.png' });
  await comparison.getByRole('button', { name: 'Save the ticked answers (1)' }).click();
  await expect(page.getByText('Answers saved: 1.')).toBeVisible();
  await page.getByText('Submissions and changes (2)').click(); // the form was read again
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Excel file of submission R2' }).click();
  expect((await download).suggestedFilename()).toBe('CLIENTM-PT-LIS-001-R2.xlsx');
  // The same submission as a page to print; going back opens the form again.
  const back = page.url();
  await page.getByRole('link', { name: 'Print or PDF of submission R2' }).click();
  const paper = page.getByRole('article', { name: 'Submitted form' });
  await expect(paper.getByText(/^Submission CLIENTM-PT-LIS-001 · R2, by /)).toBeVisible();
  await expect(paper.getByRole('rowheader', { name: 'Opening hours' }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/submission-document.png', fullPage: true });
  await page.goto(back);
  await page.getByText('Submissions and changes (2)').click();
  await expect(page.getByText('Shorter on holidays')).toBeVisible();
  await page.getByRole('button', { name: 'Return to the market' }).click();
  await page.getByLabel('Question').selectOption({ label: 'Opening hours' });
  await page.getByLabel('What to fix').fill('Add the Sunday hours');
  await page.screenshot({ path: 'test-results/market-review-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Return the form' }).click();
  await expect(page.getByText('Add the Sunday hours')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Accept the form' })).toHaveCount(0);

  // MI-5: the store the market proposed gets its Project ID from a person.
  await page.goto('/proposals?tab=records');
  await expect(page.locator('.ocs-tabs [aria-current=page]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Check the store: Store Braga, Braga' }).click();
  await expect(page.getByText('Proposed by Person 01, of the market')).toBeVisible();
  await page.getByLabel('City code').fill('BRG');
  await page.getByLabel('Folder standard').selectOption('S');
  await expect(page.getByRole('checkbox', { name: 'Store form' })).toBeChecked();
  await page.screenshot({ path: 'test-results/market-store-decide-en.png', fullPage: true });
  await page.getByRole('button', { name: 'Create the store' }).click();
  await expect(page.getByText('Store Braga, Braga')).toHaveCount(0);
  await page.goto('/projects');
  await page.getByRole('link', { name: 'CLIENTM-PT-BRG-001', exact: true }).first().click();
  await page.getByRole('link', { name: /^(Installation|History)$/ }).click();
  await page.getByRole('link', { name: 'Market input', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Store form v1' })).toBeVisible(); // opened with the store
});

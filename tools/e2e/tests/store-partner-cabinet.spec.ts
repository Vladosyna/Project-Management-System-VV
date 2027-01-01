// PC AC1 (D-83): a person of an installer company joins by link and sees the jobs of that company, not the shell of staff.
// External access is switched off on the server until its security review, so the signed-in calls go to the second, test-only API
// on the same database (apps/api market-server.ts). Runs after smoke.spec (one worker, by name).
import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { invitePartnerUser, inviteUser } from '@ocs/core/identity';
import { createJob, showStorePage } from '@ocs/core/installers';
import { installerReadings, saveInstallationPoint } from '@ocs/core/lifecycle';
import { createClient, createPartner, createSite } from '@ocs/core/org';
import { saveProposal } from '@ocs/core/quotations';
import { createRuntime, type Runtime } from '@ocs/core/runtime';
import { aStaffActor, runAsOwner } from '@ocs/testing';
import { acceptInvite } from '../accept-invite.ts';
import { MARKET_API_PORT } from '../playwright.config.ts';

const director = aStaffActor({ roles: ['director'] });
let rt: Runtime;
let token = '';
let store = '';

test.beforeAll(async () => {
  const databaseUrl = process.env.OCS_E2E_DATABASE_URL ?? '';
  const auth = { secret: randomBytes(32).toString('hex'), baseURL: 'http://localhost' };
  rt = createRuntime({ databaseUrl, auth });
  const client = { shortCode: 'CLIENTP', name: 'Client P' };
  const { id: clientId } = await rt.kernel.execute(createClient, director, client, 'test');
  const place = { clientId, countryCode: 'PT', cityCode: 'LIS', cityName: 'Lisbon', standard: 'S' };
  const ids: string[] = [];
  for (const n of ['1', '2']) {
    const company = { realName: `Cabinet Company ${n}`, countryCode: 'PT' };
    const { id: partnerId } = await rt.kernel.execute(createPartner, director, company, 'test');
    const site = { ...place, name: `Cabinet store ${n}` };
    const { id: siteId } = await rt.kernel.execute(createSite, director, site, 'test');
    const job = { siteId, partnerId, scope: 'full', sensorCount: 4, sowVersion: 'v1.0' };
    ids.push(partnerId);
    const proposal = { siteId, proposalRef: 'P-1', items: [{ code: 'G6S-W', count: 2 }] };
    const { id: proposalId } = await rt.kernel.execute(saveProposal, director, proposal, 'test');
    if (n === '1') store = siteId;
    for (const pointNo of [1, 2]) {
      const point = { siteId, proposalId, id: null, revision: null, pointNo, model: 'G6S' };
      const placed = { ...point, location: `Door ${String(pointNo)}` };
      await rt.kernel.execute(saveInstallationPoint, director, placed, 'test');
    }
    const { id } = await rt.kernel.execute(createJob, director, job, 'test');
    const told = `UPDATE installer_job SET status = 'scheduled', scheduled_on = '2027-02-01' WHERE id = $1`;
    await runAsOwner(databaseUrl, told, [id]);
  }
  await rt.kernel.execute(showStorePage, director, { siteId: store }, 'test');
  const person = { partnerId: ids[0], email: 'installer01@example.test' };
  ({ token } = await rt.kernel.execute(invitePartnerUser, director, person, 'test'));
});
test.afterAll(async () => {
  await rt.close();
});

test('an installer signs in and sees the own jobs only, on every address', async ({ page }) => {
  let open = true;
  await page.route(/\/api\/(me|partner\/.*)$/, async (route) => {
    if (!open) return route.continue();
    const url = new URL(route.request().url());
    url.port = String(MARKET_API_PORT);
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await page.goto(`/accept-invitation#${token}`);
  await acceptInvite(page, 'Person Installer', randomBytes(12).toString('hex'));
  await expect(page.getByRole('heading', { name: 'Your installation jobs' })).toBeVisible();
  await expect(page.getByText('Cabinet store 1', { exact: false })).toBeVisible();
  await expect(page.getByText('Cabinet store 2', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cabinet store 1', exact: false }).click();
  // E12 AC2: the site page a PM showed.
  await page.getByRole('tab', { name: 'Store' }).click();
  await expect(page.getByRole('row', { name: 'G6S-W 2' })).toBeVisible();
  await page.getByRole('tab', { name: 'People' }).click();
  // PC AC2: who comes to the store.
  await page.getByLabel('First name').fill('Crew');
  await page.getByLabel('Last name').fill('Member 01');
  await page.getByLabel('Mobile phone').fill('+351 900 000 001');
  await page.getByLabel('Passport number').fill('TEST 0001');
  await page.getByRole('button', { name: 'Send the list' }).click();
  await expect(page.getByText('Sent. The project manager confirms it.')).toBeVisible();
  // One code after another: the next point opens by itself.
  await page.getByRole('tab', { name: 'Cameras' }).click();
  for (const n of ['1', '2']) {
    await expect(page.getByRole('heading', { name: `Now point ${n}: Door ${n}` })).toBeVisible();
    await page.getByLabel('Code on the device').fill(`SN:CABINET-E2E-${n}`);
    await page.getByRole('button', { name: 'Save' }).click();
  }
  await expect(page.getByText('Every point has its camera.', { exact: false })).toBeVisible();
  await expect(page.getByText('Waits for confirmation')).toHaveCount(3); // two cameras and the crew
  await expect
    .poll(async () => (await rt.kernel.read(installerReadings, director, { siteId: store })).readings.length)
    .toBe(2);
  // PC AC4: a photo of the visit; one that is no photo is refused.
  await page.getByRole('tab', { name: 'Photos and papers' }).click();
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
  await page.getByLabel('Choose photos or files').setInputFiles([
    { name: 'camera-1.jpg', mimeType: 'image/jpeg', buffer: jpg },
    { name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no photo') },
  ]);
  await expect(page.getByText('notes.jpg: this file type is not accepted.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take back: camera-1.jpg' })).toBeVisible();
  await page.screenshot({ path: 'test-results/partner-cabinet.png', fullPage: true });
  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Your installation jobs' })).toBeVisible();
  // The real server: external access is closed.
  open = false;
  await page.goto('/');
  await expect(page.getByText('This access is not open yet.', { exact: false })).toBeVisible();
});

test('the PM confirms the whole visit with one button', async ({ page }) => {
  const person = { email: 'pm-cabinet@example.test', roles: ['pm'] };
  const { token: invite } = await rt.kernel.execute(inviteUser, director, person, 'test');
  await page.goto(`/accept-invitation#${invite}`);
  await acceptInvite(page, 'Person Manager', randomBytes(12).toString('hex'));
  await page.goto(`/sites/${store}/installation`);
  await expect(page.getByRole('heading', { name: 'Scanned by the installer: 2' })).toBeVisible();
  await page.screenshot({ path: 'test-results/pm-readings.png', fullPage: true });
  await expect(page.getByText('Crew Member 01 · +351 900 000 001')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm the crew' }).click();
  // D-101: the PM writes the crew down; it is in the letter to the store.
  await page.getByRole('button', { name: 'Write the crew down' }).click();
  await page.getByLabel('First name').fill('Written');
  await page.getByRole('button', { name: 'Save the crew' }).click();
  await expect(page.getByText('Written Member 01')).toBeVisible();
  await expect(page.getByText('Confirmed', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Confirm all (2)' }).click();
  await expect(page.getByText('Confirmed: 2.')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'CABINET-E2E-2', exact: false })).toBeVisible();
  await page.goto(`/sites/${store}/files`);
  const confirm = page.getByRole('row', { name: /camera-1\.jpg/ }).getByRole('button', { name: 'Confirm' });
  await confirm.click();
  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole('row', { name: /camera-1\.jpg/ })).toBeVisible();
});

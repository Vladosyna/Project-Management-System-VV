// PC AC1 (D-83): a person of an installer company joins by link and sees the jobs of that company, not the shell of staff.
// External access is switched off on the server until its security review, so the signed-in calls go to the second, test-only API
// on the same database (apps/api market-server.ts). Runs after smoke.spec (one worker, by name).
import { randomBytes } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { invitePartnerUser } from '@ocs/core/identity';
import { createJob } from '@ocs/core/installers';
import { createClient, createPartner, createSite } from '@ocs/core/org';
import { createRuntime, type Runtime } from '@ocs/core/runtime';
import { aStaffActor, runAsOwner } from '@ocs/testing';
import { acceptInvite } from '../accept-invite.ts';
import { MARKET_API_PORT } from '../playwright.config.ts';

const director = aStaffActor({ roles: ['director'] });
let rt: Runtime;
let token = '';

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
    const { id } = await rt.kernel.execute(createJob, director, job, 'test');
    const told = `UPDATE installer_job SET status = 'scheduled', scheduled_on = '2027-02-01' WHERE id = $1`;
    await runAsOwner(databaseUrl, told, [id]);
  }
  const person = { partnerId: ids[0], email: 'installer01@example.test' };
  ({ token } = await rt.kernel.execute(invitePartnerUser, director, person, 'test'));
});
test.afterAll(async () => {
  await rt.close();
});

test('an installer signs in and sees the own jobs only, on every address', async ({ page }) => {
  let open = true;
  await page.route(/\/api\/(me|partner\/jobs)$/, async (route) => {
    if (!open) return route.continue();
    const url = new URL(route.request().url());
    url.port = String(MARKET_API_PORT);
    await route.fulfill({ response: await route.fetch({ url: url.href }) });
  });
  await page.goto(`/accept-invitation#${token}`);
  await acceptInvite(page, 'Person Installer', 'a long installer passphrase');
  await expect(page.getByRole('heading', { name: 'Your installation jobs' })).toBeVisible();
  await expect(page.getByText('Cabinet store 1', { exact: false })).toBeVisible();
  await expect(page.getByText('Cabinet store 2', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/partner-cabinet.png', fullPage: true });
  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Your installation jobs' })).toBeVisible();
  // The real server: external access is closed.
  open = false;
  await page.goto('/');
  await expect(page.getByText('This access is not open yet.', { exact: false })).toBeVisible();
});

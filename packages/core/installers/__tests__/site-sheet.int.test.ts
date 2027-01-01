// E12 AC2 — the installer's site page. Invented names only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { createTemplate, marketInputV2, openRequest, saveAnswers } from '../../forms/index.ts';
import { Conflict, Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { saveProposal } from '../../quotations/index.ts';
import { createJob } from '../commands/create-job.ts';
import { showStorePage, withdrawStorePage } from '../commands/store-page.ts';
import { siteSheet } from '../queries/site-sheet.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let siteId: string;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  for (const c of [
    createClient,
    createSite,
    createTemplate,
    openRequest,
    saveAnswers,
    saveProposal,
    createJob,
  ])
    t.grant(pm, c.permission);
  t.grant(pm, siteSheet.permission, showStorePage.permission, withdrawStorePage.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    pm,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  ({ id: siteId } = await t.kernel.execute(
    createSite,
    pm,
    { clientId, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store 1', standard: 'S' },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('a store with nothing recorded gives an empty page, not an error', async () => {
  expect(await t.kernel.read(siteSheet, pm, { siteId })).toMatchObject({
    storeName: 'Store 1',
    plannedInstallationDate: null,
    jobs: [],
    devices: [],
    facts: [],
    readiness: [],
  });
});

it('puts the plan, the site answers, the readiness items and the open job on one page, without prices or people', async () => {
  const { id: templateId } = await t.kernel.execute(createTemplate, pm, marketInputV2, 'test');
  const { id: requestId } = await t.kernel.execute(openRequest, pm, { siteId, templateId }, 'test');
  await t.kernel.execute(
    saveAnswers,
    pm,
    {
      requestId,
      answers: [
        { field: 'street', value: 'Example Street 1' },
        { field: 'ceiling_height_m', value: 4.2 },
        { field: 'onsite_contact_name', value: 'Person 01' },
        { field: 'c_ladder', value: { done: true, evidence: 'Ladder in the back office' } },
      ],
    },
    'test',
  );
  await t.kernel.execute(
    saveProposal,
    pm,
    { siteId, items: [{ code: 'G6-W', count: 5 }], proposalRef: 'Proposal 0001' },
    'test',
  );
  await t.kernel.execute(
    createJob,
    pm,
    { siteId, scope: 'full', sensorCount: 5, sowVersion: 'VV-SOW-INST v1' },
    'test',
  );
  const page = await t.kernel.read(siteSheet, pm, { siteId });
  expect(page).toMatchObject({
    jobs: [{ scope: 'full', sensorCount: 5, sowVersion: 'VV-SOW-INST v1', scheduledOn: null }],
    devices: [{ item: 'G6-W', count: 5 }],
  });
  expect(page.facts.find((f) => f.key === 'ceiling_height_m')).toMatchObject({ answer: '4.2' });
  expect(page.facts[0]).toMatchObject({ key: 'street', answer: 'Example Street 1' });
  expect(page.missing).toContain('ZIP code');
  // A conditional question that does not apply is not asked for.
  expect(page.facts.map((f) => f.key)).not.toContain('night_window');
  expect(page.readiness.find((r) => r.answer !== null)?.answer).toBe('In place, Ladder in the back office');
  expect(JSON.stringify(page)).not.toContain('Person 01');
  expect(JSON.stringify(page)).not.toMatch(/installer"|price|partner/i);
});

it('a person shows the page to the installer, sees when it has changed since, and takes it back', async () => {
  const shown = async () => (await t.kernel.read(siteSheet, pm, { siteId })).shown;
  const show = (actor = pm) => t.kernel.execute(showStorePage, actor, { siteId }, 'test');
  const withdraw = () => t.kernel.execute(withdrawStorePage, pm, { siteId }, 'test');
  expect(await shown()).toBeNull();
  await expect(withdraw()).rejects.toBeInstanceOf(Conflict);
  await expect(show({ ...pm, via: 'mcp:test' })).rejects.toBeInstanceOf(Forbidden);
  await show();
  expect(await shown()).toMatchObject({ changed: false });
  const items = [{ code: 'G6-W', count: 6 }];
  await t.kernel.execute(saveProposal, pm, { siteId, items, proposalRef: 'Proposal 0002' }, 'test');
  expect(await shown()).toMatchObject({ changed: true });
  await show();
  expect(await shown()).toMatchObject({ changed: false });
  expect(await countRows(testDb.url, 'installer_page')).toBe(2);
  await withdraw();
  expect(await shown()).toBeNull();
});

it('an archived store is not found, and R&D may not read it', async () => {
  await expect(t.kernel.read(siteSheet, aStaffActor({ roles: ['rnd'] }), { siteId })).rejects.toBeInstanceOf(
    Forbidden,
  );
  await runAsOwner(testDb.url, `UPDATE site SET archived_at = now() WHERE id = $1`, [siteId]);
  await expect(t.kernel.read(siteSheet, pm, { siteId })).rejects.toBeInstanceOf(NotFound);
});

// R34, R35, R38, R39 (D-37): what the market still owes on a store's form, and when the PM is reminded.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { randomUUID } from 'node:crypto';
import { createTemplate, openRequest, reviewRequest, saveAnswers } from '../../forms/index.ts';
import { openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { formReminders } from '../queries/form-reminders.ts';

const director = aStaffActor({ roles: ['director'] });
const system = systemActor('form-reminders');
let now = new Date('2026-12-07T09:00:00Z'); // a Monday
let testDb: TestDatabase;
let t: TestKernel;
let clientId = '';
let siteId = '';
let requestId = '';
const save = (field: string, value: unknown) =>
  t.kernel.execute(saveAnswers, director, { requestId, answers: [{ field, value }], reason: 'Told' }, 'test');
const owed = async (day: string) => {
  now = new Date(`${day}T10:00:00Z`);
  return (await t.kernel.read(formReminders, system, {}))[0];
};
const sql = (text: string, values: unknown[] = []) => runAsOwner(testDb.url, text, values);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(director, createClient.permission, createSite.permission, createTemplate.permission);
  t.grant(director, openRequest.permission, saveAnswers.permission, reviewRequest.permission);
  t.grant(system, formReminders.permission);
  const client = { shortCode: 'CLIENTA', name: 'Client A' };
  ({ id: clientId } = await t.kernel.execute(createClient, director, client, 'test'));
  const store = { clientId, countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Store 01' };
  ({ id: siteId } = await t.kernel.execute(createSite, director, { ...store, standard: 'S' }, 'test'));
  const field = {
    section: 'A1',
    labelZh: '问题',
    requirement: 'required',
    answeredBy: 'market',
    type: 'text',
  };
  const item = { ...field, type: 'checklist_item' };
  const fields = [
    { ...field, key: 'opening_hours', labelEn: 'Opening hours' },
    { ...field, key: 'floor_plan', labelEn: 'Floor plan', type: 'attachment_slot' },
    { ...field, key: 'switch', labelEn: 'Extra switch', answeredBy: 'vionvision' },
    { ...field, key: 'access', labelEn: 'Access contact', dueOffset: 'd_minus_2' },
    { ...item, key: 'permit', labelEn: 'Permit', dueOffset: 'd_minus_20' },
    { ...item, key: 'installed', labelEn: 'Equipment installed' },
  ];
  const template = { name: 'Market Input', version: 1, fields };
  const { id: templateId } = await t.kernel.execute(createTemplate, director, template, 'test');
  ({ id: requestId } = await t.kernel.execute(openRequest, director, { siteId, templateId }, 'test'));
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('R34: counts from the day the market has both the form and a link, and stops at the first answer', async () => {
  expect(await owed('2026-12-18')).toMatchObject({ r34: false }); // no link: nothing was sent
  await sql(
    `INSERT INTO market_link (id, client_id, country_code, token_hash, expires_at, created_by, created_at)
     VALUES ($1, $2, 'GB', repeat('a', 64), '2027-06-01', $3, '2026-12-08T09:00:00Z')`,
    [randomUUID(), clientId, director.id],
  );
  expect(await owed('2026-12-10')).toMatchObject({ r34: false });
  expect(await owed('2026-12-11')).toMatchObject({ r34: true }); // Tue → Fri
  await save('opening_hours', '9 to 18');
  expect(await owed('2026-12-11')).toMatchObject({ r34: false });
});

it("R35: from D−20 the market's own answers that are due; ours and later ones are not counted", async () => {
  await sql(`UPDATE site SET planned_installation_date = '2027-02-26' WHERE id = $1`, [siteId]);
  expect(await owed('2026-12-11')).toMatchObject({ r35: [] });
  await sql(`UPDATE site SET planned_installation_date = '2026-12-18' WHERE id = $1`, [siteId]);
  expect(await owed('2026-12-11')).toMatchObject({ r35: ['Floor plan', 'Permit'] });
});

it('R38: a promise past its day, one reminder per form; a new day or the file settles it', async () => {
  await save('floor_plan', { status: 'to_be_provided', on: '2026-12-14' });
  await save('permit', { done: false, later: { on: '2026-12-16', blocks: true } });
  expect(await owed('2026-12-14')).toMatchObject({ r38: null });
  expect(await owed('2026-12-15')).toMatchObject({ r38: { day: '2026-12-14', items: ['Floor plan'] } });
  expect(await owed('2026-12-17')).toMatchObject({
    r38: { day: '2026-12-16', items: ['Floor plan', 'Permit'] },
  });
  await save('permit', { done: true, evidence: 'E-mail' });
  await save('floor_plan', { status: 'to_be_provided', on: '2026-12-21' });
  const after = await owed('2026-12-17');
  expect(after?.r38).toBeNull();
  expect(after?.promisedDays.sort()).toEqual(['2026-12-14', '2026-12-16', '2026-12-21']);
});

it('R39: two working days after the last return, until it is submitted again; nothing once installed', async () => {
  await sql(`UPDATE form_request SET status = 'submitted', current_revision = 1`);
  now = new Date('2026-12-17T10:00:00Z'); // a Thursday
  const toFix = [{ field: 'opening_hours', body: 'Which days?' }];
  await t.kernel.execute(reviewRequest, director, { requestId, decision: 'returned', toFix }, 'test');
  expect(await owed('2026-12-18')).toMatchObject({ r39: false });
  expect(await owed('2026-12-21')).toMatchObject({ r39: true, revision: 1 });
  await sql(`UPDATE form_request SET status = 'submitted', current_revision = 2`);
  expect(await owed('2026-12-21')).toMatchObject({ r39: false });
  await sql(`UPDATE form_request SET status = 'returned'`);
  await sql(
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id) VALUES ($1, $2, $3, 'installed', '2026-12-18', $4)`,
    [randomUUID(), clientId, siteId, director.id],
  );
  expect(await owed('2026-12-21')).toMatchObject({ r39: false, r35: [] });
});

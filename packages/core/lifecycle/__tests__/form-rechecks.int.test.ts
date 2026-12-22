// R43 (D-37 decision 5): what changed on a form after it was accepted, and the go/no-go it takes back from D−2.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { randomUUID } from 'node:crypto';
import { createTemplate, openRequest, requestForm, reviewRequest, saveAnswers } from '../../forms/index.ts';
import { NotFound, openTestKernel, systemActor, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { reopenGoNoGo } from '../commands/reopen-go-no-go.ts';
import { formRechecks } from '../queries/form-rechecks.ts';

const director = aStaffActor({ roles: ['director'] });
const system = systemActor('form-recheck');
let now = new Date('2026-12-07T09:00:00Z'); // a Monday
let testDb: TestDatabase;
let t: TestKernel;
let siteId = '';
let requestId = '';
const later = () => (now = new Date(now.getTime() + 60_000));
const save = (field: string, value: unknown) => {
  later();
  const input = { requestId, answers: [{ field, value }], reason: 'Told by the market' };
  return t.kernel.execute(saveAnswers, director, input, 'test');
};
const accept = () => {
  later();
  return t.kernel.execute(reviewRequest, director, { requestId, decision: 'reviewed' }, 'test');
};
const step = async (name: string) => {
  later();
  const id = randomUUID();
  await runAsOwner(
    testDb.url,
    `INSERT INTO site_step (id, client_id, site_id, step, done_on, actor_id, created_at)
     SELECT $1, client_id, id, $2, '2026-12-07', $3, $4 FROM site WHERE id = $5`,
    [id, name, director.id, now, siteId],
  );
  return id;
};
const plan = (day: string) =>
  runAsOwner(testDb.url, `UPDATE site SET planned_installation_date = $1 WHERE id = $2`, [day, siteId]);
const recheck = async () => (await t.kernel.read(formRechecks, system, {}))[0];
const settled = { done: true, evidence: 'E-mail from the market' };

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url, { clock: () => now });
  t.grant(director, createClient.permission, createSite.permission, createTemplate.permission);
  t.grant(director, openRequest.permission, saveAnswers.permission, reviewRequest.permission);
  t.grant(director, requestForm.permission);
  t.grant(system, formRechecks.permission, reopenGoNoGo.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    director,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const place = { clientId, countryCode: 'GB', cityCode: 'LON', cityName: 'London', name: 'Store 01' };
  ({ id: siteId } = await t.kernel.execute(createSite, director, { ...place, standard: 'S' }, 'test'));
  const field = {
    section: 'A1',
    labelZh: '问题',
    requirement: 'required',
    answeredBy: 'market',
    type: 'text',
  };
  const fields = [
    { ...field, key: 'opening_hours', labelEn: 'Opening hours' },
    { ...field, key: 'store_name', labelEn: 'Store name' },
    { ...field, key: 'c_ladder', labelEn: 'Ladder', type: 'checklist_item', dueOffset: 'd_minus_2' },
  ];
  const template = { name: 'Market Input', version: 1, fields };
  const { id: templateId } = await t.kernel.execute(createTemplate, director, template, 'test');
  ({ id: requestId } = await t.kernel.execute(openRequest, director, { siteId, templateId }, 'test'));
  await save('opening_hours', '9 to 18');
  await save('store_name', 'Store 01');
  await save('c_ladder', settled);
  expect(await recheck()).toBeUndefined(); // never submitted
  later();
  await runAsOwner(testDb.url, `UPDATE form_request SET status = 'submitted', current_revision = 1`, []);
  await runAsOwner(
    testDb.url,
    `INSERT INTO form_revision (id, client_id, request_id, revision, answers, submitted_by, submitted_via, submitted_at)
     VALUES ($1, $2, $3, 1, '[]', $4, 'staff', $5)`,
    [randomUUID(), clientId, requestId, director.id, now],
  );
  await accept();
});
afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('names what touches a decision; other answers, and a value changed back, do not count', async () => {
  await save('store_name', 'Store 01 North');
  expect((await recheck())?.forms).toMatchObject([{ changed: [] }]);
  await save('opening_hours', '10 to 18');
  expect((await recheck())?.forms).toMatchObject([
    { revision: 3, changed: [{ key: 'opening_hours', topic: 'visit' }] },
  ]);
  const form = await t.kernel.read(requestForm, director, { requestId });
  expect(form.recheck).toEqual([{ key: 'opening_hours', topic: 'visit' }]);
  await save('opening_hours', '9 to 18');
  expect((await recheck())?.forms).toMatchObject([{ changed: [] }]);
  await save('opening_hours', '11 to 18');
  await accept();
  expect((await recheck())?.forms).toMatchObject([{ changed: [] }]);
});

it('from D−2 a readiness item that no longer holds takes the go/no-go back, once', async () => {
  const stepId = await step('go_no_go');
  await plan('2026-12-10'); // D−3
  await save('c_ladder', { ...settled, evidence: 'Photo' });
  await save('c_ladder', { done: false });
  expect(await recheck()).toMatchObject({ late: false, reopen: null });
  await plan('2026-12-09'); // D−2
  await save('c_ladder', { ...settled, evidence: 'Photo 2' });
  expect(await recheck()).toMatchObject({ late: true, reopen: null }); // changed, still in place
  await save('c_ladder', { done: false });
  expect(await recheck()).toMatchObject({ reopen: { stepId, items: ['Ladder'] }, settledSteps: [] });

  const input = { siteId, stepId, items: ['Ladder'] };
  await t.kernel.execute(reopenGoNoGo, system, input, 'system');
  await expect(t.kernel.execute(reopenGoNoGo, system, input, 'system')).rejects.toBeInstanceOf(NotFound);
  expect(await recheck()).toMatchObject({ reopen: null, settledSteps: [] });
  await save('c_ladder', settled);
  await step('go_no_go');
  expect(await recheck()).toMatchObject({ reopen: null, settledSteps: [stepId] });
  await step('installed');
  await save('c_ladder', { done: false });
  expect(await recheck()).toMatchObject({ reopen: null, forms: [{ changed: [] }] });
});

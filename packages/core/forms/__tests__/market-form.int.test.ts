// MI-5 (D-37 decision 1, D-70 (2)) — the market reads and fills only its own stores' forms: no internal question, no
// other country, nothing switched off; "fill for all" never overwrites. Anonymised data only.
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import type { Actor } from '@ocs/contracts';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  NotFound,
  openTestKernel,
  systemActor,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import {
  confirmMarketCode,
  createMarketLink,
  createTemplate,
  marketActor,
  marketForms,
  openRequest,
  requestForm,
  requestMarketCode,
  saveAnswers,
  saveMarketAnswers,
  setUpField,
} from '../index.ts';

const staff = aStaffActor({ roles: ['director'] });
const system = systemActor('market-link');
let testDb: TestDatabase;
let t: TestKernel;
let market: Actor;
const requests: string[] = [];
const field = (key: string, more: Record<string, unknown> = {}) => ({
  key,
  section: 'A1',
  labelEn: key,
  labelZh: key,
  type: 'text',
  requirement: 'required',
  answeredBy: 'market',
  ...more,
});
const save = (n: number, answers: Record<string, unknown>, onlyEmpty = false) =>
  t.kernel.execute(
    saveMarketAnswers,
    market,
    {
      requestId: requests[n],
      answers: Object.entries(answers).map(([key, value]) => ({ field: key, value })),
      onlyEmpty,
    },
    'test',
  );
const staffForm = (n: number) => t.kernel.read(requestForm, staff, { requestId: requests[n] });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  const commands = [createClient, createSite, createTemplate, openRequest, setUpField, saveAnswers];
  t.grant(staff, ...commands.map((c) => c.permission), createMarketLink.permission, requestForm.permission);
  t.grant(system, requestMarketCode.permission, confirmMarketCode.permission, marketActor.permission);
  const { id: clientId } = await t.kernel.execute(
    createClient,
    staff,
    { shortCode: 'CLIENTA', name: 'Client A' },
    'test',
  );
  const fields = [
    field('contact'),
    field('sensors', { answeredBy: 'vionvision' }),
    field('parking'),
    field('ladder', { type: 'checklist_item', section: 'C', dueOffset: 'd_minus_2' }),
  ];
  const { id: templateId } = await t.kernel.execute(
    createTemplate,
    staff,
    { name: 'Market Input', version: 1, fields },
    'test',
  );
  // Two stores in Spain, one in France.
  for (const [countryCode, cityCode] of [
    ['ES', 'MAD'],
    ['ES', 'BCN'],
    ['FR', 'PAR'],
  ]) {
    const place = { clientId, countryCode, cityCode, cityName: 'City', name: 'Store', standard: 'S' };
    const { id: siteId } = await t.kernel.execute(createSite, staff, place, 'test');
    const { id } = await t.kernel.execute(openRequest, staff, { siteId, templateId }, 'test');
    requests.push(id);
    if (cityCode === 'MAD')
      await t.kernel.execute(
        setUpField,
        staff,
        {
          siteId,
          requestId: id,
          field: 'parking',
          appliesTo: 'market',
          setting: 'off',
          reason: 'Internal reason',
        },
        'test',
      );
  }
  const lastDay = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  const link = { clientId, countryCode: 'ES', lastDay };
  const { token } = await t.kernel.execute(createMarketLink, staff, link, 'test');
  const email = 'person01@example.test';
  const { code } = await t.kernel.execute(
    requestMarketCode,
    system,
    { token, name: 'Person 01', email },
    'test',
  );
  const { session } = await t.kernel.execute(confirmMarketCode, system, { token, email, code }, 'test');
  const actor = await t.kernel.read(marketActor, system, { session: session?.token });
  if (!actor) throw new Error('no market session');
  market = actor;
  t.grant(market, marketForms.permission, saveMarketAnswers.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

it('shows the stores of its country with the questions it answers, and no reason or staff id', async () => {
  const page = await t.kernel.read(marketForms, market, {});
  expect(page.stores.map((s) => s.projectId)).toEqual(['CLIENTA-ES-BCN-001', 'CLIENTA-ES-MAD-001']);
  for (const store of page.stores) {
    expect(store.forms.map((f) => f.fields.map((x) => x.key))).toEqual([['contact', 'ladder']]);
    expect(store.forms[0]).toMatchObject({ name: 'Market Input', progress: { answered: 0, required: 2 } });
  }
  expect(JSON.stringify(page)).not.toContain('Internal reason');
  expect(JSON.stringify(page)).not.toContain(staff.id);
});

it('saves under the person; other countries, internal and switched-off questions are refused', async () => {
  expect(await save(0, { contact: 'Store manager' })).toEqual({ saved: 1, kept: [], status: 'in_progress' });
  expect(
    await countRows(testDb.url, `form_answer WHERE answered_via = 'link' AND answered_by = $1`, [market.id]),
  ).toBe(1);
  expect(
    await countRows(testDb.url, `audit_event WHERE actor_kind = 'market' AND actor_id = $1`, [market.id]),
  ).toBe(1);
  await expect(save(2, { contact: 'x' })).rejects.toBeInstanceOf(NotFound);
  await expect(save(0, { sensors: 'x' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(save(0, { parking: 'x' })).rejects.toBeInstanceOf(ValidationFailed);
});

it('"fill for all" fills the empty store and keeps the answered one', async () => {
  expect(await save(0, { contact: 'Market team' }, true)).toMatchObject({ saved: 0, kept: ['contact'] });
  expect(await save(1, { contact: 'Market team' }, true)).toMatchObject({ saved: 1, kept: [] });
  const form = await staffForm(0);
  expect(form.fields.find((f) => f.key === 'contact')?.answer).toMatchObject({
    value: 'Store manager',
    via: 'link',
  });
});

it('"later, does not block" counts only once staff agree (D-70 (2))', async () => {
  const later = { on: '2027-01-15', blocks: false };
  // The browser cannot agree for the PM.
  await save(0, { ladder: { done: false, later: { ...later, agreed: true } } });
  expect((await staffForm(0)).missing).toContain('ladder');
  const agree = { requestId: requests[0], answers: [{ field: 'ladder', value: { done: false, later } }] };
  await t.kernel.execute(saveAnswers, staff, agree, 'test');
  expect((await staffForm(0)).missing).not.toContain('ladder');
});

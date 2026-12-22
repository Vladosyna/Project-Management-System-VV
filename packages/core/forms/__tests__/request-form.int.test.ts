// forms.request.read — MI-1 (D-37): a store's Market Input form for staff. Every field comes with its current answer
// and whether it applies: a conditional field applies only while the earlier field has the named answer and applies
// itself (a chain), and then it is required. The missing required fields come first, and progress is "x of y required"
// answered. TBC and an attachment "to be provided" count as missing and are listed apart (Vlad, 1 Dec on PR 255).
// Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { openRequest } from '../commands/open-request.ts';
import { saveAnswers } from '../commands/save-answers.ts';
import { addField } from '../commands/add-field.ts';
import { setUpField } from '../commands/set-up-field.ts';
import { requestForm } from '../queries/request-form.ts';

const pm = aStaffActor({ roles: ['pm'] });
const other = aStaffActor();
const director = aStaffActor({ roles: ['director'] });
let testDb: TestDatabase;
let t: TestKernel;
let requestId: string;
let siteId: string;
let scope: { templateId: string; clientId: string };
const f = (key: string, type: string, more: Record<string, unknown> = {}) => ({
  key,
  section: 'A1',
  labelEn: key,
  labelZh: key,
  type,
  requirement: 'required',
  answeredBy: 'market',
  ...more,
});
const save = (answers: { field: string; value: unknown }[]) =>
  t.kernel.execute(saveAnswers, pm, { requestId, answers }, 'test');
const read = () => t.kernel.read(requestForm, pm, { requestId });

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    createTemplate.permission,
    openRequest.permission,
    saveAnswers.permission,
    requestForm.permission,
  );
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const site = await t.kernel.execute(
    createSite,
    pm,
    { clientId: a.id, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  );
  const fields = [
    f('store_id', 'text'),
    f('poe', 'yes_no_tbc'),
    f('switch_model', 'text', { requirement: 'conditional', condition: { field: 'poe', equals: 'yes' } }),
    f('notes', 'text', { requirement: 'optional' }),
    f('c_ladder', 'checklist_item', { section: 'C', dueOffset: 'd_minus_2' }),
    f('floor_plan', 'attachment_slot'),
    f('extra_switch', 'yes_no_tbc', {
      requirement: 'conditional',
      condition: { field: 'poe', equals: 'yes' },
    }),
    f('extra_model', 'text', {
      requirement: 'conditional',
      condition: { field: 'extra_switch', equals: 'yes' },
    }),
  ];
  const tpl = await t.kernel.execute(
    createTemplate,
    pm,
    { name: 'Market Input', version: 1, fields },
    'test',
  );
  siteId = site.id;
  scope = { templateId: tpl.id, clientId: a.id };
  t.grant(director, setUpField.permission, addField.permission);
  ({ id: requestId } = await t.kernel.execute(
    openRequest,
    pm,
    { siteId: site.id, templateId: tpl.id },
    'test',
  ));
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('forms.request.read — MI-1', () => {
  it('a new form: every field, the conditional one not applying, missing first, 0 of 3 required', async () => {
    const form = await read();
    expect(form).toMatchObject({
      status: 'not_started',
      template: { name: 'Market Input', version: 1 },
      progress: { answered: 0, required: 4, tbc: 0 },
      missing: ['store_id', 'poe', 'c_ladder', 'floor_plan'],
      tbc: [],
    });
    expect(form.fields.map((x) => [x.key, x.applies, x.answer])).toEqual([
      ['store_id', true, null],
      ['poe', true, null],
      ['switch_model', false, null],
      ['notes', true, null],
      ['c_ladder', true, null],
      ['floor_plan', true, null],
      ['extra_switch', false, null],
      ['extra_model', false, null],
    ]);
  });

  it('PoE = yes makes the switch model apply and required; the current answers come with the fields', async () => {
    await save([
      { field: 'store_id', value: 'S-1' },
      { field: 'poe', value: 'yes' },
    ]);
    const form = await read();
    expect(form).toMatchObject({
      status: 'in_progress',
      progress: { answered: 2, required: 6, tbc: 0 },
      missing: ['switch_model', 'c_ladder', 'floor_plan', 'extra_switch'],
    });
    expect(form.fields.find((x) => x.key === 'store_id')?.answer).toMatchObject({
      value: 'S-1',
      via: 'staff',
    });
  });

  it('PoE changed to no: the switch model no longer applies, even when it was answered', async () => {
    await save([{ field: 'switch_model', value: 'SW-24' }]);
    await save([{ field: 'poe', value: 'no' }]);
    expect(await read()).toMatchObject({
      progress: { answered: 2, required: 4 },
      missing: ['c_ladder', 'floor_plan'],
    });
  });

  it('a chain: PoE turns no, so the extra switch and its model stop applying, though answered yes', async () => {
    await save([{ field: 'poe', value: 'yes' }]);
    await save([
      { field: 'extra_switch', value: 'yes' },
      { field: 'extra_model', value: 'SW-8' },
    ]);
    const applies = async () => Object.fromEntries((await read()).fields.map((x) => [x.key, x.applies]));
    expect(await applies()).toMatchObject({ extra_switch: true, extra_model: true });
    await save([{ field: 'poe', value: 'no' }]);
    expect(await applies()).toMatchObject({ extra_switch: false, extra_model: false });
  });

  it('TBC and an attachment to be provided count as missing and are listed apart', async () => {
    await save([
      { field: 'poe', value: 'tbc' },
      { field: 'floor_plan', value: { status: 'to_be_provided', note: 'After the mall approves' } },
    ]);
    expect(await read()).toMatchObject({
      progress: { answered: 1, required: 4, tbc: 2 },
      missing: ['poe', 'c_ladder', 'floor_plan'],
      tbc: ['poe', 'floor_plan'],
    });
  });

  it('an unknown request is not found; an actor without the permission is refused', async () => {
    await expect(t.kernel.read(requestForm, pm, { requestId: randomUUID() })).rejects.toBeInstanceOf(
      NotFound,
    );
    await expect(t.kernel.read(requestForm, other, { requestId })).rejects.toBeInstanceOf(Forbidden);
  });

  it('D-37 decision 4: an item is off for the market, on again for one store, or optional; a person with a reason', async () => {
    const set = (scope: string, setting: string, actor = director) =>
      t.kernel.execute(
        setUpField,
        actor,
        { siteId, requestId, field: 'c_ladder', appliesTo: scope, setting, reason: 'Installer brings it' },
        'test',
      );
    const item = async () => {
      const form = await read();
      const field = form.fields.find((x) => x.key === 'c_ladder');
      return [field?.requirement ?? null, form.missing.includes('c_ladder'), form.off.map((o) => o.scope)];
    };
    expect(await item()).toEqual(['required', true, []]);
    await set('market', 'off');
    expect(await item()).toEqual([null, false, ['market']]);
    await set('store', 'on');
    expect(await item()).toEqual(['required', true, []]);
    await set('store', 'optional');
    expect(await item()).toEqual(['optional', false, []]);
    await expect(set('store', 'optional')).rejects.toThrow('already');
    await expect(set('store', 'off', pm)).rejects.toThrow(Forbidden);
    await expect(set('store', 'off', { ...director, via: 'claude' })).rejects.toThrow('a person');
  });

  it('D-72: an added item shows for its scope only; the client setting gives way to the market one', async () => {
    const add = (labelEn: string, scope: string, actor = director) =>
      t.kernel.execute(
        addField,
        actor,
        {
          siteId,
          requestId,
          appliesTo: scope,
          labelEn,
          labelZh: labelEn,
          requirement: 'required',
          reason: 'Lift in mall',
        },
        'test',
      );
    const { field } = await add('Lift booked', 'store');
    await add('Mall permit', 'client');
    await expect(add('lift booked', 'store')).rejects.toThrow('already');
    await expect(add('Other', 'store', pm)).rejects.toThrow(Forbidden);
    await expect(add('Other', 'store', { ...director, via: 'claude' })).rejects.toThrow('a person');

    const labels = async (id: string) =>
      (await t.kernel.read(requestForm, pm, { requestId: id })).fields
        .filter((x) => x.type === 'checklist_item')
        .map((x) => [x.labelEn, x.dueOffset]);
    const mine = await labels(requestId);
    expect(mine).toContainEqual(['Lift booked', 'd_minus_2']);
    const { templateId, clientId } = scope;
    const second = await t.kernel.execute(
      createSite,
      pm,
      { clientId, countryCode: 'FR', cityCode: 'PAR', cityName: 'Paris', name: 'Two', standard: 'S' },
      'test',
    );
    const other = await t.kernel.execute(openRequest, pm, { siteId: second.id, templateId }, 'test');
    expect((await labels(other.id)).map(([l]) => l)).toEqual(['c_ladder', 'Mall permit']);

    const set = (scopeOf: string, setting: string) =>
      t.kernel.execute(
        setUpField,
        director,
        {
          siteId: second.id,
          requestId: other.id,
          field: 'c_ladder',
          appliesTo: scopeOf,
          setting,
          reason: 'x',
        },
        'test',
      );
    await set('client', 'off');
    expect((await labels(other.id)).map(([l]) => l)).toEqual(['Mall permit']);
    await set('market', 'on');
    expect((await labels(other.id)).map(([l]) => l)).toEqual(['c_ladder', 'Mall permit']);
    await save([{ field, value: { done: true, evidence: 'Booking mail' } }]);
    expect((await read()).missing).not.toContain(field);
  });
});

// forms.template.create — MI-1 (D-37): a director or the sponsor creates a Market Input template version with its fields
// (rows, D-37 §1). Field keys are unique; an enum needs options; a conditional field names an earlier field and the value
// that switches it on; a name and version exist once. A person only. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  RuleViolation,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createProgramme } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';

const director = aStaffActor({ roles: ['director'] });
const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
const field = (key: string, more: Record<string, unknown> = {}) => ({
  key,
  section: 'A1',
  labelEn: `Label ${key}`,
  labelZh: `标签 ${key}`,
  type: 'text',
  requirement: 'required',
  answeredBy: 'market',
  ...more,
});
const fields = [
  field('store_id'),
  field('poe', { section: 'B2', type: 'yes_no_tbc' }),
  field('switch_model', {
    section: 'B2',
    requirement: 'conditional',
    condition: { field: 'poe', equals: 'yes' },
  }),
  field('cable', { section: 'B3', type: 'enum', options: ['Cat5e', 'Cat6', 'Cat6A'] }),
  field('extra_switch', {
    section: 'B4',
    requirement: 'optional',
    answeredBy: 'vionvision',
    dueOffset: 'd_minus_20',
  }),
];
const create = (input: Record<string, unknown>, actor = director) =>
  t.kernel.execute(createTemplate, actor, { name: 'Market Input', version: 1, fields, ...input }, 'test');

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(director, createTemplate.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('forms.template.create — MI-1', () => {
  it('creates a base template with its fields in order', async () => {
    const { id } = await create({});
    expect(await countRows(testDb.url, 'form_field WHERE template_id = $1', [id])).toBe(5);
    expect(
      await countRows(testDb.url, "form_field WHERE template_id = $1 AND key = 'cable' AND sort_order = 4", [
        id,
      ]),
    ).toBe(1);
  });

  it('refuses a key twice, an enum without options, a condition on a missing field, and a conditional without one', async () => {
    for (const bad of [
      [field('a'), field('a')],
      [field('a', { type: 'enum' })],
      [field('a', { requirement: 'conditional', condition: { field: 'nope', equals: 'yes' } })],
      [field('a', { requirement: 'conditional' })],
      // The condition must be an answer of the field it names (yes / no / tbc here).
      [
        field('poe', { type: 'yes_no_tbc' }),
        field('b', { requirement: 'conditional', condition: { field: 'poe', equals: 'Yes' } }),
      ],
    ])
      await expect(create({ name: 'Bad', fields: bad })).rejects.toBeInstanceOf(ValidationFailed);
  });

  it('the same name and version exist once', async () => {
    await expect(create({})).rejects.toBeInstanceOf(Conflict);
    await expect(create({ version: 2 })).resolves.toMatchObject({ id: expect.any(String) as string });
  });

  it('only a director or the sponsor, and never an AI agent', async () => {
    await expect(create({ version: 3 }, pm)).rejects.toBeInstanceOf(Forbidden);
    await expect(create({ version: 3 }, { ...director, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(
      Forbidden,
    );
  });

  it("a client's template needs an existing client and, if given, one of that client's programmes (D-32)", async () => {
    t.grant(director, createClient.permission, createProgramme.permission);
    const a = await t.kernel.execute(
      createClient,
      director,
      { shortCode: 'CLIENTA', name: 'Client A' },
      'test',
    );
    const b = await t.kernel.execute(
      createClient,
      director,
      { shortCode: 'CLIENTB', name: 'Client B' },
      'test',
    );
    const progB = await t.kernel.execute(
      createProgramme,
      director,
      { clientId: b.id, name: 'Programme B' },
      'test',
    );
    const progA = await t.kernel.execute(
      createProgramme,
      director,
      { clientId: a.id, name: 'Programme A' },
      'test',
    );
    await expect(create({ name: 'Scoped', clientId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
    await expect(create({ name: 'Scoped', clientId: a.id, programmeId: progB.id })).rejects.toBeInstanceOf(
      RuleViolation,
    );
    await expect(create({ name: 'Scoped', clientId: a.id, programmeId: progA.id })).resolves.toMatchObject({
      id: expect.any(String) as string,
    });
  });
});

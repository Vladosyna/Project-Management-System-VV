// Vionvision Market Input template v1 (MI-1, D-37): the fields of the market input file, Parts A, B and C,
// with the fields D-37 adds (contact phones, store access contact, opening hours, mall rules). The data goes through
// forms.template.create unchanged, so every key is unique, every condition names an earlier field and one of its answers.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { marketInputV1 } from '../templates/market-input-v1.ts';
import { marketInputV2 } from '../templates/market-input-v2.ts';

const director = aStaffActor({ roles: ['director'] });
let testDb: TestDatabase;
let t: TestKernel;

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(director, createTemplate.permission);
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('Market Input template v1', () => {
  it('is a base template (no client) that forms.template.create accepts as it is', async () => {
    expect(marketInputV1).toMatchObject({ name: 'Vionvision Market Input', version: 1 });
    expect(marketInputV1).not.toHaveProperty('clientId');
    const { id } = await t.kernel.execute(createTemplate, director, marketInputV1, 'test');
    expect(await countRows(testDb.url, 'form_field WHERE template_id = $1', [id])).toBe(
      marketInputV1.fields.length,
    );
  });

  it('Part A has the store, contact, technical and attachment fields of the file, required as there', () => {
    const required = marketInputV1.fields.filter((f) => f.requirement === 'required').map((f) => f.key);
    for (const key of ['store_id', 'country', 'store_type', 'expected_date', 'static_ip', 'floor_plan'])
      expect(required).toContain(key);
    expect(marketInputV1.fields.filter((f) => f.type === 'attachment_slot')).toHaveLength(5);
  });

  it('adds phones, the store access contact (by D−2), opening hours and the mall rules (D-37)', () => {
    const byKey = new Map(marketInputV1.fields.map((f) => [f.key, f]));
    expect(byKey.get('onsite_contact_phone')?.requirement).toBe('required');
    expect(byKey.get('access_contact_name')).toMatchObject({
      requirement: 'required',
      dueOffset: 'd_minus_2',
    });
    expect(byKey.get('opening_hours')?.requirement).toBe('required');
    expect(byKey.get('mall_lead_days')).toMatchObject({
      requirement: 'conditional',
      condition: { field: 'in_mall', equals: 'yes' },
    });
  });

  it('Part B adds only new technical fields; switch model and provider only when PoE = yes (Vlad on PR 221)', () => {
    const b = marketInputV1.fields.filter((f) => f.section.startsWith('B'));
    expect(b.map((f) => f.key)).not.toContain('expected_date');
    for (const key of ['poe_switch_model', 'poe_switch_provider'])
      expect(b.find((f) => f.key === key)?.condition).toEqual({ field: 'poe_available', equals: 'yes' });
    expect(b.find((f) => f.key === 'additional_switch')?.answeredBy).toBe('vionvision');
  });

  it('Part C is the readiness checklist: 2 items at D−20, 8 at D−2 (R31), DPIA before calibration', () => {
    const c = marketInputV1.fields.filter((f) => f.type === 'checklist_item');
    const due = (d: string) => c.filter((f) => f.dueOffset === d).length;
    expect([c.length, due('d_minus_20'), due('d_minus_2'), due('before_calibration')]).toEqual([11, 2, 8, 1]);
    expect(c.find((f) => f.key === 'c_cables_ready')?.requirement).toBe('optional');
  });
});

describe('Market Input template v2', () => {
  it('is v1 plus the ceiling height as a number after the ceiling constraints, and is accepted next to v1', async () => {
    const keys = marketInputV2.fields.map((f) => f.key);
    expect(keys.filter((k) => k !== 'ceiling_height_m')).toEqual(marketInputV1.fields.map((f) => f.key));
    expect(keys.indexOf('ceiling_height_m')).toBe(keys.indexOf('ceiling_constraints') - 1);
    expect(marketInputV2.fields.find((f) => f.key === 'ceiling_height_m')).toMatchObject({
      type: 'number',
      section: 'A4',
      requirement: 'optional',
    });
    const { id } = await t.kernel.execute(createTemplate, director, marketInputV2, 'test');
    expect(await countRows(testDb.url, 'form_field WHERE template_id = $1', [id])).toBe(
      marketInputV2.fields.length,
    );
  });
});

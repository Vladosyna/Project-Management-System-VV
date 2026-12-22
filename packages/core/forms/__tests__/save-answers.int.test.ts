// forms.answer.save — MI-1b (D-37 §1): a PM saves answers on a store's Market Input form. Per field the current answer is
// superseded, then the new one inserted (one command, one audit event); the old answer is kept as history. Values are
// checked against the field's type and options. A first answer moves the request to in progress; a change after
// submission sets it to changed, review needed (Vlad on #161, MI revisions). An AI agent's answer is a proposal,
// which needs Vlad's answer on how to store it: refused for now. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import {
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { openRequest } from '../commands/open-request.ts';
import { saveAnswers } from '../commands/save-answers.ts';

const pm = aStaffActor({ roles: ['pm'] });
let testDb: TestDatabase;
let t: TestKernel;
let requestId: string;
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
const save = (answers: { field: string; value: unknown }[], actor = pm) =>
  t.kernel.execute(saveAnswers, actor, { requestId, answers }, 'test');
const current = (where = '') =>
  countRows(testDb.url, `form_answer WHERE request_id = $1 AND superseded_at IS NULL ${where}`, [requestId]);
const status = async (s: string) =>
  countRows(testDb.url, 'form_request WHERE id = $1 AND status = $2', [requestId, s]);

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(
    pm,
    createClient.permission,
    createSite.permission,
    createTemplate.permission,
    openRequest.permission,
  );
  t.grant(pm, saveAnswers.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const place = {
    clientId: a.id,
    countryCode: 'ES',
    cityCode: 'MAD',
    cityName: 'Madrid',
    name: 'Store',
    standard: 'S',
  };
  const site = await t.kernel.execute(createSite, pm, place, 'test');
  const fields = [
    f('store_id', 'text'),
    f('contact_email', 'email'),
    f('expected_date', 'date'),
    f('free_ports', 'number'),
    f('store_type', 'enum', { options: ['Boutique', 'Island', 'Other'] }),
    f('poe', 'yes_no_tbc'),
    f('c_ladder', 'checklist_item', { section: 'C', dueOffset: 'd_minus_2' }),
  ];
  const tpl = await t.kernel.execute(
    createTemplate,
    pm,
    { name: 'Market Input', version: 1, fields },
    'test',
  );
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

describe('forms.answer.save — MI-1b', () => {
  it('saves typed answers in one step; the request is in progress', async () => {
    expect(
      await save([
        { field: 'store_id', value: 'ES-0001' },
        { field: 'contact_email', value: 'person@example.com' },
        { field: 'expected_date', value: '2026-12-15' },
        { field: 'free_ports', value: 6 },
        { field: 'store_type', value: 'Island' },
        { field: 'poe', value: 'tbc' },
        { field: 'c_ladder', value: { done: true, evidence: 'Photo of the ladder in the stock room' } },
      ]),
    ).toEqual({ saved: 7 });
    expect(await current(`AND answered_via = 'staff'`)).toBe(7);
    expect(await status('in_progress')).toBe(1);
    expect(await countRows(testDb.url, 'audit_event WHERE command = $1', [saveAnswers.name])).toBe(1);
  });

  it('a new value supersedes the current one and keeps it; the same value is not saved again', async () => {
    expect(
      await save([
        { field: 'poe', value: 'yes' },
        { field: 'store_id', value: 'ES-0001' },
      ]),
    ).toEqual({ saved: 1 });
    expect(await current()).toBe(7);
    expect(
      await countRows(testDb.url, `form_answer WHERE request_id = $1 AND superseded_at IS NOT NULL`, [
        requestId,
      ]),
    ).toBe(1);
  });

  it('refuses a value of the wrong type or outside the options, and an unknown field', async () => {
    for (const bad of [
      { field: 'contact_email', value: 'not-an-email' },
      { field: 'expected_date', value: '15/12/2026' },
      { field: 'free_ports', value: -1 },
      { field: 'store_type', value: 'Kiosk' },
      { field: 'poe', value: 'Yes' },
      { field: 'c_ladder', value: true },
      { field: 'floor_plan', value: { status: 'included', on: '2026-12-20' } },
      { field: 'no_such_field', value: 'x' },
    ])
      await expect(save([bad])).rejects.toBeInstanceOf(ValidationFailed);
    expect(await current()).toBe(7);
  });

  it('a change after submission sets the request to changed, review needed', async () => {
    await runAsOwner(testDb.url, `UPDATE form_request SET status = 'submitted' WHERE id = $1`, [requestId]);
    await expect(save([{ field: 'free_ports', value: 4 }])).rejects.toBeInstanceOf(ValidationFailed);
    await t.kernel.execute(
      saveAnswers,
      pm,
      { requestId, answers: [{ field: 'free_ports', value: 4 }], reason: 'Ports counted on site' },
      'test',
    );
    expect(await status('changed_review_needed')).toBe(1);
  });

  it('refuses an AI agent for now, an unknown request, and a role without the permission', async () => {
    await expect(
      save([{ field: 'poe', value: 'no' }], { ...pm, via: 'mcp:test-agent' }),
    ).rejects.toBeInstanceOf(Forbidden);
    await expect(
      t.kernel.execute(
        saveAnswers,
        pm,
        { requestId: randomUUID(), answers: [{ field: 'poe', value: 'no' }] },
        'test',
      ),
    ).rejects.toBeInstanceOf(NotFound);
    await expect(
      save([{ field: 'poe', value: 'no' }], aStaffActor({ roles: ['sales'] })),
    ).rejects.toBeInstanceOf(Forbidden);
  });
});

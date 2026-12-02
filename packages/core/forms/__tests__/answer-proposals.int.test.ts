// forms.answer.propose — D-56 (2), D-37 channel 3: an AI agent's answer on a store's form is stored as an open
// proposal with its source message, never as the current answer; a person decides it (forms.proposal.decide, next PR).
// Only an AI agent proposes. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import { Forbidden, openTestKernel, ValidationFailed, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { openRequest } from '../commands/open-request.ts';
import { proposeAnswers } from '../commands/propose-answers.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:mail-agent' };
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
const propose = (answers: { field: string; value: unknown }[], actor: typeof pm = agent) =>
  t.kernel.execute(
    proposeAnswers,
    actor,
    { requestId, answers, sourceMessage: '<msg-1@example.com>' },
    'test',
  );
const rows = (table: string, where = '') =>
  countRows(testDb.url, `${table} WHERE request_id = $1 ${where}`, [requestId]);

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
  t.grant(pm, proposeAnswers.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const site = await t.kernel.execute(
    createSite,
    pm,
    { clientId: a.id, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  );
  const fields = [
    f('store_contact', 'text'),
    f('poe', 'yes_no_tbc'),
    f('store_type', 'enum', { options: ['Boutique', 'Island'] }),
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

describe('AI answer proposals — D-56 (2)', () => {
  it('an agent proposes answers from a message: stored as open proposals, not as answers', async () => {
    const { ids } = await propose([
      { field: 'store_contact', value: 'Store manager' },
      { field: 'poe', value: 'yes' },
    ]);
    expect(ids).toHaveLength(2);
    expect(await rows('form_answer_proposal', `AND decision IS NULL AND agent = 'mcp:mail-agent'`)).toBe(2);
    expect(await rows('form_answer')).toBe(0);
  });

  it('refuses a person proposing, a wrong value or an unknown field, and stores nothing', async () => {
    await expect(propose([{ field: 'poe', value: 'yes' }], pm)).rejects.toBeInstanceOf(Forbidden);
    await expect(propose([{ field: 'store_type', value: 'Kiosk' }])).rejects.toBeInstanceOf(ValidationFailed);
    await expect(propose([{ field: 'no_such', value: 'x' }])).rejects.toBeInstanceOf(ValidationFailed);
    expect(await rows('form_answer_proposal')).toBe(2);
  });
});

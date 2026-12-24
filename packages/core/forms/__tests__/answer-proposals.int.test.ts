// forms.answer.propose / forms.proposal.decide — D-56 (2), D-37 channel 3: an AI agent's answer on a store's form is a
// proposal with its source message, never the current answer. A person accepts it (it becomes the current answer, the
// old one superseded and kept, and the proposal links to it) or rejects it with a reason. A decided proposal is never
// decided again; rejected ones stay as history. Anonymised data only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, countRows, createTestDatabase, type TestDatabase } from '@ocs/testing';
import {
  Conflict,
  Forbidden,
  NotFound,
  openTestKernel,
  ValidationFailed,
  type TestKernel,
} from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { openConfirmations } from '../../work/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { decideProposal } from '../commands/decide-proposal.ts';
import { openRequest } from '../commands/open-request.ts';
import { proposeAnswers } from '../commands/propose-answers.ts';
import { saveAnswers } from '../commands/save-answers.ts';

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
const decide = (input: Record<string, unknown>, actor: typeof pm = pm) =>
  t.kernel.execute(decideProposal, actor, input, 'test');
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
  t.grant(pm, saveAnswers.permission, proposeAnswers.permission, decideProposal.permission);
  t.grant(pm, openConfirmations.permission);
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

  it('a person accepts: it becomes the current answer, linked; the request starts; never decided twice', async () => {
    const [id] = (await propose([{ field: 'store_contact', value: 'Area manager' }])).ids;
    await decide({ proposalId: id, decision: 'accepted' });
    expect(await rows('form_answer', `AND superseded_at IS NULL AND answered_via = 'agent'`)).toBe(1);
    expect(
      await countRows(testDb.url, 'form_answer_proposal WHERE id = $1 AND answer_id IS NOT NULL', [id]),
    ).toBe(1);
    expect(
      await countRows(testDb.url, `form_request WHERE id = $1 AND status = 'in_progress'`, [requestId]),
    ).toBe(1);
    await expect(decide({ proposalId: id, decision: 'rejected', reason: 'Late' })).rejects.toBeInstanceOf(
      Conflict,
    );
  });

  it('accepting a value equal to the current answer links to that answer, with no new row', async () => {
    const [id] = (await propose([{ field: 'store_type', value: 'Island' }])).ids;
    await t.kernel.execute(
      saveAnswers,
      pm,
      { requestId, answers: [{ field: 'store_type', value: 'Island' }] },
      'test',
    );
    await decide({ proposalId: id, decision: 'accepted' });
    expect(await rows('form_answer', `AND value = '"Island"'`)).toBe(1);
  });

  it('an answer equal to the current one is not stored; the others in the same message are (D-69)', async () => {
    const before = await rows('form_answer_proposal');
    const r = await propose([
      { field: 'store_type', value: 'Island' },
      { field: 'poe', value: 'tbc' },
    ]);
    expect(r.alreadyRecorded).toEqual(['store_type']);
    expect(r.ids).toHaveLength(1);
    expect(await propose([{ field: 'store_type', value: 'Island' }])).toEqual({
      ids: [],
      alreadyRecorded: ['store_type'],
    });
    expect(await rows('form_answer_proposal')).toBe(before + 1);
    expect(await countRows(testDb.url, `audit_event WHERE after->'alreadyRecorded' ? 'store_type'`)).toBe(2);
  });

  it('a rejection needs a reason and keeps the proposal; an agent never decides; an unknown one is not found', async () => {
    const [id] = (await propose([{ field: 'poe', value: 'no' }])).ids;
    await expect(decide({ proposalId: id, decision: 'rejected' })).rejects.toBeInstanceOf(ValidationFailed);
    await expect(decide({ proposalId: id, decision: 'rejected', reason: 'x' }, agent)).rejects.toBeInstanceOf(
      Forbidden,
    );
    await decide({ proposalId: id, decision: 'rejected', reason: 'That is the other store' });
    expect(
      await rows('form_answer_proposal', `AND decision = 'rejected' AND reject_reason IS NOT NULL`),
    ).toBe(1);
    await expect(decide({ proposalId: randomUUID(), decision: 'accepted' })).rejects.toBeInstanceOf(NotFound);
  });

  it('what a decided answer changed: the value it replaced, or nothing when there was none', async () => {
    const list = async (state: 'open' | 'decided', id = '') =>
      (await t.kernel.read(openConfirmations, pm, { state })).find((r) => r.id === id);
    const [first, wrong] = (
      await propose([
        { field: 'store_type', value: 'Boutique' },
        { field: 'poe', value: 'no' },
      ])
    ).ids;
    expect((await list('open', first))?.change).toBeUndefined();
    await decide({ proposalId: first, decision: 'accepted' });
    await decide({ proposalId: wrong, decision: 'rejected', reason: 'Not sure' });
    const [second] = (await propose([{ field: 'store_type', value: 'Island' }])).ids;
    await decide({ proposalId: second, decision: 'accepted' });
    expect((await list('decided', first))?.change).toMatchObject({ before: 'Island', after: 'Boutique' });
    expect((await list('decided', second))?.change).toMatchObject({ before: 'Boutique', after: 'Island' });
    expect((await list('decided', wrong))?.change).toMatchObject({ type: 'yes_no_tbc', before: null });
  });
});

// forms.openProposals.read — D-56 (2), MI-3: the PM's review list of an AI agent's open proposed answers on a store's
// Market Input form. Each with its field and labels, the proposed value next to the current answer, the agent, the
// source message and when; in field order. A decided proposal leaves the list. Anonymised data only.
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { aStaffActor, createTestDatabase, runAsOwner, type TestDatabase } from '@ocs/testing';
import { Forbidden, NotFound, openTestKernel, type TestKernel } from '../../kernel/index.ts';
import { createClient, createSite } from '../../org/index.ts';
import { createTemplate } from '../commands/create-template.ts';
import { openRequest } from '../commands/open-request.ts';
import { proposeAnswers } from '../commands/propose-answers.ts';
import { saveAnswers } from '../commands/save-answers.ts';
import { openProposals } from '../queries/open-proposals.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = { ...pm, via: 'mcp:mail-agent' };
const other = aStaffActor();
let testDb: TestDatabase;
let t: TestKernel;
let requestId: string;
const f = (key: string, type: string) => ({
  key,
  section: 'A1',
  labelEn: `${key} (EN)`,
  labelZh: `${key}（中文）`,
  type,
  requirement: 'required',
  answeredBy: 'market',
});

beforeAll(async () => {
  testDb = await createTestDatabase(inject('postgresUrl'));
  t = await openTestKernel(testDb.url);
  t.grant(pm, createClient.permission, createSite.permission, createTemplate.permission);
  t.grant(pm, openRequest.permission, saveAnswers.permission, proposeAnswers.permission);
  t.grant(pm, openProposals.permission);
  const a = await t.kernel.execute(createClient, pm, { shortCode: 'CLIENTA', name: 'Client A' }, 'test');
  const site = await t.kernel.execute(
    createSite,
    pm,
    { clientId: a.id, countryCode: 'ES', cityCode: 'MAD', cityName: 'Madrid', name: 'Store', standard: 'S' },
    'test',
  );
  const fields = [f('store_contact', 'text'), f('poe', 'yes_no_tbc'), f('landlord', 'text')];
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
  await t.kernel.execute(
    saveAnswers,
    pm,
    { requestId, answers: [{ field: 'store_contact', value: 'Store manager' }] },
    'test',
  );
  // Proposed in reverse field order: the list follows the form, not the order proposed.
  await t.kernel.execute(
    proposeAnswers,
    agent,
    {
      requestId,
      answers: [
        { field: 'landlord', value: 'Mall office' },
        { field: 'poe', value: 'yes' },
        { field: 'store_contact', value: 'Assistant manager' },
      ],
      sourceMessage: '<msg-1@example.com>',
    },
    'test',
  );
});

afterAll(async () => {
  await t.close();
  await testDb.drop();
});

describe('forms.openProposals.read — D-56 (2), MI-3', () => {
  it('lists the open proposals in field order, each next to the current answer, with agent and source', async () => {
    const list = await t.kernel.read(openProposals, pm, { requestId });
    expect(list.map((p) => [p.field, p.value, p.current])).toEqual([
      ['store_contact', 'Assistant manager', 'Store manager'],
      ['poe', 'yes', null],
      ['landlord', 'Mall office', null],
    ]);
    expect(list[0]).toMatchObject({
      labelEn: 'store_contact (EN)',
      labelZh: 'store_contact（中文）',
      type: 'text',
      agent: 'mcp:mail-agent',
      sourceMessage: '<msg-1@example.com>',
    });
    expect(typeof list[0]?.proposedAt).toBe('string');
  });

  it('a decided proposal leaves the list', async () => {
    await runAsOwner(
      testDb.url,
      `UPDATE form_answer_proposal SET decision = 'rejected', decided_by = $1, decided_at = now(),
        reject_reason = 'Not the store contact' WHERE request_id = $2 AND value = '"Assistant manager"'`,
      [pm.id, requestId],
    );
    const list = await t.kernel.read(openProposals, pm, { requestId });
    expect(list.map((p) => p.field)).toEqual(['poe', 'landlord']);
  });

  it('an unknown request is not found; a role without the permission is refused', async () => {
    await expect(
      t.kernel.read(openProposals, pm, { requestId: '00000000-0000-4000-8000-000000000000' }),
    ).rejects.toBeInstanceOf(NotFound);
    await expect(t.kernel.read(openProposals, other, { requestId })).rejects.toBeInstanceOf(Forbidden);
  });
});

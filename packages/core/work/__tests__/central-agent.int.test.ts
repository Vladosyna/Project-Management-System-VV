// D-07: the central agent (a system actor) proposes from a letter through the same command as everybody; a person accepts.
// It cannot decide a proposal or open a case itself.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { aiAgentActor, Forbidden, systemActor } from '../../kernel/index.ts';
import { caseList, mailInbox, openCase, receiveMail } from '../../cases/index.ts';
import { siteList } from '../../org/index.ts';
import { assignPm, createAiProposal, decideAiProposal, openAiProposals } from '../index.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const agent = aiAgentActor();
const mailbox = systemActor('case-mail');
let w: WorkWorld;

beforeAll(async () => {
  w = await openWorkWorld();
  await w.account(pm);
  const { t } = w;
  t.grant(pm, assignPm.permission, caseList.permission);
  t.grant(pm, openAiProposals.permission, decideAiProposal.permission, openCase.permission);
  t.grant(mailbox, receiveMail.permission);
  t.grant(agent, mailInbox.permission, siteList.permission, caseList.permission);
  t.grant(agent, createAiProposal.permission, openAiProposals.permission);
});
afterAll(async () => {
  await w.close();
});

it('reads the inbox and the stores, proposes once, and a person accepts', async () => {
  const { t, siteId, clientId } = w;
  await t.kernel.execute(assignPm, pm, { siteId, pmId: pm.id }, 'test');
  const letter = {
    ...{
      messageId: '<a@x>',
      references: [],
      direction: 'in',
      subject: 'Counts are zero',
      body: 'Since Monday.',
    },
    ...{ fromAddress: 'person@client-a.example', fromName: null, attachmentNames: [] },
    sentAt: '2026-12-02T08:00:00.000Z',
  };
  await t.kernel.execute(receiveMail, mailbox, { letters: [letter] }, 'system');
  const [mail] = await t.kernel.read(mailInbox, agent, {});
  const [site] = await t.kernel.read(siteList, agent, {});
  expect(site).toMatchObject({ id: siteId, pmId: pm.id });

  const source = { kind: 'mail', ref: `case_mail:${mail?.id ?? ''}` };
  const input = {
    ...{ clientId, siteId, ownerId: pm.id, type: 'data', priority: 'P1' },
    ...{ title: 'Counts are zero', source },
  };
  const propose = () =>
    t.kernel.execute(
      createAiProposal,
      agent,
      { siteId, targetCommand: 'cases.case.open', input, source },
      'system',
    );
  const { proposalId } = await propose();
  expect(await propose()).toMatchObject({ proposalId, duplicate: true });
  expect(await t.kernel.read(openAiProposals, agent, {})).toMatchObject([{ source: { ref: source.ref } }]);
  expect(await t.kernel.read(caseList, pm, {})).toHaveLength(0);

  const accept = { proposalId, decision: 'accept' };
  await expect(t.kernel.execute(decideAiProposal, agent, accept, 'system')).rejects.toBeInstanceOf(Forbidden);
  await expect(t.kernel.execute(openCase, agent, input, 'system')).rejects.toBeInstanceOf(Forbidden);
  await t.kernel.execute(decideAiProposal, pm, accept, 'web');
  expect(await t.kernel.read(caseList, pm, {})).toMatchObject([{ title: 'Counts are zero', ownerId: pm.id }]);
  expect(await t.kernel.read(openAiProposals, agent, { state: 'decided' })).toMatchObject([
    { source: { ref: source.ref } },
  ]);
});

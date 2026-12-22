// work.decision.* — I12 (D-58): asked with options, a decider and a due date; decided once, by that person only.
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { aStaffActor } from '@ocs/testing';
import { Conflict, Forbidden, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { decide } from '../commands/decide.ts';
import { openDecision } from '../commands/open-decision.ts';
import { withdrawDecision } from '../commands/withdraw-decision.ts';
import { decisions } from '../queries/decisions.ts';
import { openWorkWorld, type WorkWorld } from './fixture.ts';

const pm = aStaffActor({ roles: ['pm'] });
const sponsor = aStaffActor({ roles: ['sponsor'] });
const director = aStaffActor({ roles: ['director'] });
let now = new Date('2026-12-07T09:00:00Z');
let w: WorkWorld;
const ask = (more: Record<string, unknown> = {}, actor = pm) =>
  w.t.kernel.execute(
    openDecision,
    actor,
    {
      question: 'Go on without the PO?',
      options: ['Yes', 'No'],
      deciderId: sponsor.id,
      due: '2026-12-10',
      ...more,
    },
    'test',
  );
const answer = (decisionId: string, actor = sponsor) =>
  w.t.kernel.execute(decide, actor, { decisionId, answer: 'Yes', reason: 'Letter received' }, 'test');
const withdraw = (decisionId: string, actor = pm) =>
  w.t.kernel.execute(withdrawDecision, actor, { decisionId, reason: 'PO arrived' }, 'test');

beforeAll(async () => {
  w = await openWorkWorld({ clock: () => now });
  w.t.grant(
    pm,
    openDecision.permission,
    decide.permission,
    withdrawDecision.permission,
    decisions.permission,
  );
  w.t.grant(sponsor, decide.permission, decisions.permission);
  w.t.grant(director, withdrawDecision.permission);
  for (const a of [pm, sponsor, director]) await w.account(a);
});
afterAll(async () => {
  await w.close();
});

it('asks with real options, a real decider, a real store and a date not past', async () => {
  await expect(ask({ options: ['Yes', 'Yes'] })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(ask({ due: '2026-12-01' })).rejects.toBeInstanceOf(ValidationFailed);
  await expect(ask({ deciderId: randomUUID() })).rejects.toBeInstanceOf(RuleViolation);
  await expect(ask({ siteId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  await expect(ask({ clientId: randomUUID() })).rejects.toBeInstanceOf(NotFound);
  await expect(ask({}, sponsor)).rejects.toBeInstanceOf(Forbidden);
});

it('only the decider decides, once, and never an AI agent; the list shows it with the answer', async () => {
  const { id } = await ask({ siteId: w.siteId });
  now = new Date('2026-12-11T09:00:00Z');
  expect(await w.t.kernel.read(decisions, sponsor, { mine: true })).toMatchObject([
    {
      id,
      clientCode: 'CLIENTA',
      siteId: w.siteId,
      overdue: true,
      status: 'open',
      askedBy: { userId: pm.id },
    },
  ]);
  await expect(answer(id, pm)).rejects.toBeInstanceOf(Forbidden);
  await expect(answer(id, { ...sponsor, via: 'mcp:test-agent' })).rejects.toBeInstanceOf(Forbidden);
  await answer(id);
  await expect(answer(id)).rejects.toBeInstanceOf(Conflict);
  await expect(withdraw(id)).rejects.toBeInstanceOf(Conflict);
  expect(await w.t.kernel.read(decisions, pm, {})).toMatchObject([
    {
      id,
      status: 'decided',
      overdue: false,
      answer: 'Yes',
      reason: 'Letter received',
      closedOn: '2026-12-11',
    },
  ]);
  expect(await w.t.kernel.read(decisions, pm, { mine: true })).toEqual([]);
});

it('who asked or a director withdraws it; open ones come first, the earliest due on top', async () => {
  const { id: late } = await ask({ due: '2026-12-20', clientId: w.clientId });
  const { id: soon } = await ask({ due: '2026-12-15' });
  await expect(withdraw(soon, sponsor)).rejects.toBeInstanceOf(Forbidden);
  const order = async () => (await w.t.kernel.read(decisions, pm, {})).map((d) => d.id);
  expect((await order()).slice(0, 2)).toEqual([soon, late]);
  now = new Date('2026-12-12T09:00:00Z');
  await withdraw(soon, director);
  expect((await order()).slice(0, 2)).toEqual([late, soon]);
});

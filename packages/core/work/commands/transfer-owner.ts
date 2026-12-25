// work.owner.transfer — D-34 C8: one audited step moves everything a flagged leaver owns to the new owner (the named
// successor unless another person is given): their open actions (open or in progress), the active sites where they
// are the PM or the engineer (D-98), and through the cases module their cases not closed and work items not done or rejected (E13 AC3).
// Done and cancelled actions keep their owner (history). Never to someone who is leaving. A person only.
import { z } from 'zod';
import { moveOpenCaseOwnership } from '../../cases/index.ts';
import { defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import {
  activeStaffAmong,
  lockActiveLeaver,
  moveExtraPm,
  moveOpenActions,
  moveSiteEngineer,
  moveSitePm,
} from '../repository.ts';

const CITE = 'D-34 C8';

export const transferOwner = defineCommand({
  name: 'work.owner.transfer',
  permission: workPermissions.transferOwner,
  input: z.object({ fromUserId: z.uuid(), toUserId: z.uuid().optional() }),
  describe: (i) => `Move what ${i.fromUserId} owns to ${i.toUserId ?? 'the successor'}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'work.owner.transfer (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const leaver = await lockActiveLeaver(ctx.tx, i.fromUserId);
    if (!leaver) throw new RuleViolation(CITE, 'flag the person as leaving first');
    const to = i.toUserId ?? leaver.successorId;
    if (!to) throw new RuleViolation(CITE, 'name the new owner: the leaver has no successor');
    if (to === i.fromUserId || (await lockActiveLeaver(ctx.tx, to)))
      throw new RuleViolation(CITE, 'the new owner must be someone who stays');
    if (!(await activeStaffAmong(ctx.tx, [to])).has(to)) throw new NotFound('user', to);
    const actions = await moveOpenActions(ctx.tx, i.fromUserId, to);
    const sites = await moveSitePm(ctx.tx, i.fromUserId, to);
    const extraSites = await moveExtraPm(ctx.tx, i.fromUserId, to);
    const engineerOf = await moveSiteEngineer(ctx.tx, i.fromUserId, to);
    const { cases, workItems } = await moveOpenCaseOwnership(ctx.tx, i.fromUserId, to);
    ctx.emit(
      'work.owner.transferred',
      { fromUserId: i.fromUserId, toUserId: to, actions, sites, extraSites, engineerOf, cases, workItems },
      null,
    );
    return {
      result: {
        toUserId: to,
        actions: actions.length,
        sites: sites.length,
        cases: cases.length,
        workItems: workItems.length,
      },
      audit: {
        objectType: 'staff_leaver',
        objectId: i.fromUserId,
        clientId: null,
        before: { ownerId: i.fromUserId, actions, sites, extraSites, engineerOf, cases, workItems },
        after: { ownerId: to, handoverNote: leaver.handoverNote },
      },
    };
  },
});

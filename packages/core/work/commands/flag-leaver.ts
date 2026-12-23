// work.leaver.flag — D-34 C8 (E13 AC3): a director flags a staff member as leaving, with the leaving date, the person
// who takes over and a handover note. One active flag per person. R26 then treats the leaver's sites as without an owner,
// and R33 flags what they still own until work.owner.transfer moves it. A person only. Kept apart from identity
// (protected): the flag is its own table (0031).
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { activeStaffAmong, insertLeaver, lockActiveLeaver } from '../repository.ts';

const CITE = 'D-34 C8';

export const flagLeaver = defineCommand({
  name: 'work.leaver.flag',
  permission: workPermissions.flagLeaver,
  input: z.object({
    userId: z.uuid(),
    leftOn: z.iso.date(),
    successorId: z.uuid().optional(),
    handoverNote: z.string().trim().min(1).max(2000).optional(),
  }),
  describe: (i) => `Flag ${i.userId} as leaving on ${i.leftOn}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'work.leaver.flag (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const known = await activeStaffAmong(ctx.tx, [i.userId, ...(i.successorId ? [i.successorId] : [])]);
    if (!known.has(i.userId)) throw new NotFound('user', i.userId);
    if (i.successorId) {
      if (i.successorId === i.userId) throw new RuleViolation(CITE, 'the successor is another person');
      if (!known.has(i.successorId)) throw new NotFound('user', i.successorId);
      if (await lockActiveLeaver(ctx.tx, i.successorId))
        throw new RuleViolation(CITE, 'the successor is leaving too; name someone who stays');
    }
    if (await lockActiveLeaver(ctx.tx, i.userId))
      throw new Conflict('this person is already flagged as leaving');
    const row = {
      userId: i.userId,
      leftOn: i.leftOn,
      successorId: i.successorId ?? null,
      handoverNote: i.handoverNote ?? null,
      flaggedBy: ctx.actor.id,
      flaggedAt: ctx.now,
    };
    await insertLeaver(ctx.tx, row);
    ctx.emit('work.leaver.flagged', { userId: i.userId, successorId: row.successorId }, null);
    return {
      result: { userId: i.userId },
      audit: { objectType: 'staff_leaver', objectId: i.userId, clientId: null, before: null, after: row },
    };
  },
});

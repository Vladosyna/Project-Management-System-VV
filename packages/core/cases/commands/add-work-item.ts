// cases.workItem.add — E6 AC2: a team's task under a case — one team, one owner, a blocking flag (blocking items set
// the case ETA) and an optional first ETA (kept in the ETA history). AC6 / case-rules "Triage": an R&D work item
// (ALG, PLT, FW, TST) needs the triage facts first — store, at least one device, firmware or algorithm version, the
// time window and evidence; an incomplete case goes back to the reporter, not to R&D. A DEL item needs none.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { devicesOf, insertWorkItem, isActiveStaff, lockCase, workItemNumber } from '../repository.ts';

const TEAMS = ['ALG', 'PLT', 'FW', 'DEL', 'TST'] as const;

export const addWorkItem = defineCommand({
  name: 'cases.workItem.add',
  permission: casesPermissions.addWorkItem,
  input: z.object({
    caseId: z.uuid(),
    team: z.enum(TEAMS),
    title: z.string().trim().min(1).max(200),
    ownerId: z.uuid().optional(),
    blocking: z.boolean().default(true),
    eta: z.iso.date().optional(),
  }),
  describe: (i) => `Add a ${i.team} work item to case ${i.caseId}`,
  handle: async (ctx, i) => {
    const c = await lockCase(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    if (c.status === 'closed') throw new RuleViolation('case-rules States', 'the case is closed');
    if (i.team !== 'DEL') {
      const missing = [
        c.siteId === null && 'store',
        (await devicesOf(ctx.tx, c.id)).length === 0 && 'device SN',
        c.firmwareVersion === null && c.algorithmVersion === null && 'firmware or algorithm version',
        (c.windowFrom === null || c.windowTo === null) && 'time window',
        c.evidence === null && 'evidence',
      ].filter((m): m is string => typeof m === 'string');
      if (missing.length > 0)
        throw new RuleViolation(
          'case-rules Triage (E6 AC6)',
          `complete the case before R&D: ${missing.join(', ')}`,
        );
    }
    if (i.ownerId && !(await isActiveStaff(ctx.tx, i.ownerId)))
      throw new RuleViolation('case-rules Objects', 'the owner must be an active staff member');
    const row = {
      id: ctx.newId(),
      clientId: c.clientId,
      caseId: c.id,
      team: i.team,
      title: i.title,
      ownerId: i.ownerId ?? null,
      status: 'open' as const,
      blocking: i.blocking,
      eta: i.eta ?? null,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    const history = i.eta
      ? {
          id: ctx.newId(),
          clientId: c.clientId,
          workItemId: row.id,
          eta: i.eta,
          setBy: ctx.actor.id,
          setAt: ctx.now,
        }
      : null;
    const number = workItemNumber(i.team, await insertWorkItem(ctx.tx, row, history));
    ctx.emit(
      'cases.workItem.added',
      { caseId: c.id, workItemId: row.id, team: i.team, ownerId: row.ownerId },
      c.clientId,
    );
    return {
      result: { id: row.id, number },
      audit: {
        objectType: 'work_item',
        objectId: row.id,
        clientId: c.clientId,
        before: null,
        after: { ...row, number },
      },
    };
  },
});

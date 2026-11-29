// cases.caseThread.read — D-53 (E6 AC3): the full internal thread of a case, oldest first — every comment with its
// author, team, audience and who published it. Staff only; the client reads cases.clientCases.read.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { caseById, threadOf } from '../repository.ts';

export const caseThread = defineQuery({
  name: 'cases.caseThread.read',
  permission: casesPermissions.caseThread,
  input: z.object({ caseId: z.uuid() }),
  handle: async (ctx, i) => {
    if (!(await caseById(ctx.tx, i.caseId))) throw new NotFound('case', i.caseId);
    return (await threadOf(ctx.tx, [i.caseId])).map((m) => ({
      id: m.id,
      authorId: m.authorId,
      authorKind: m.authorKind,
      team: m.teamLabel,
      body: m.body,
      audience: m.audience,
      publishedBy: m.publishedBy,
      publishedAt: m.publishedAt,
      at: m.createdAt,
    }));
  },
});

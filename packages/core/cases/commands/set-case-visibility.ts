// cases.caseVisibility.set — case-rules "Visibility" (D-53): the delivery owner opens a case to the client with a
// client-facing title and, if known, the committed client date (never the internal ETA); or takes it back to internal.
// Opening it shows the client only the comments published to it.
import { z } from 'zod';
import { defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { refusePartnerName } from '../../org/index.ts';
import { casesPermissions } from '../permissions.ts';
import { lockCase, updateCase } from '../repository.ts';

export const setCaseVisibility = defineCommand({
  name: 'cases.caseVisibility.set',
  permission: casesPermissions.setCaseVisibility,
  input: z.object({
    caseId: z.uuid(),
    visibility: z.enum(['internal', 'client']),
    clientTitle: z.string().trim().min(1).max(200).optional(),
    committedClientDate: z.iso.date().optional(),
  }),
  describe: (i) => `Set case ${i.caseId} to ${i.visibility}`,
  handle: async (ctx, i) => {
    const c = await lockCase(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    const clientTitle = i.clientTitle ?? c.clientTitle;
    if (i.visibility === 'client' && !clientTitle)
      throw new ValidationFailed([{ path: 'clientTitle', message: 'a client-facing title' }]);
    if (i.visibility === 'client') await refusePartnerName(ctx.tx, clientTitle);
    const after = {
      visibility: i.visibility,
      clientTitle,
      committedClientDate: i.committedClientDate ?? c.committedClientDate,
    };
    await updateCase(ctx.tx, c.id, after);
    ctx.emit('cases.case.visibilityChanged', { caseId: c.id, visibility: i.visibility }, c.clientId);
    return {
      result: { id: c.id, visibility: i.visibility },
      audit: {
        objectType: 'case',
        objectId: c.id,
        clientId: c.clientId,
        before: {
          visibility: c.visibility,
          clientTitle: c.clientTitle,
          committedClientDate: c.committedClientDate,
        },
        after,
      },
    };
  },
});

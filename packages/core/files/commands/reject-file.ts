// files.file.reject — D-46 (2), 08-ai-and-mcp: a person refuses a file an AI agent, a mail or an installer brought in, with a
// reason. Its card goes to the archive, never deleted (SOP-DEL-02); a confirmed version it was to replace stays in force.
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { lockActiveFile, updateFile } from '../repository.ts';

export const rejectFile = defineCommand({
  name: 'files.file.reject',
  permission: filesPermissions.rejectFile,
  input: z.object({ fileId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Reject file ${i.fileId}: ${i.reason}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('files.file.reject (a person, not an AI agent)');
    const file = await lockActiveFile(ctx.tx, i.fileId);
    if (!file) throw new NotFound('stored_file', i.fileId);
    if (file.confirmedAt) throw new Conflict('this file is already confirmed');
    if (file.dingtalkDentryId)
      throw new RuleViolation('D-97', 'this version is in the DingTalk project folder: put it right there');
    if (file.ownerType === 'form_request')
      throw new RuleViolation('D-37', "the market's own file: ask the market in the form for another one");
    await updateFile(ctx.tx, file.id, { archivedAt: ctx.now });
    ctx.emit('files.file.rejected', { fileId: file.id }, file.clientId);
    return {
      result: { id: file.id },
      audit: {
        ...{ objectType: 'stored_file', objectId: file.id, clientId: file.clientId, before: file },
        after: { archivedAt: ctx.now, reason: i.reason, decision: 'rejected' },
      },
    };
  },
});

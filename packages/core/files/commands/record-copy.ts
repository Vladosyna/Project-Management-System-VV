// files.copy.record — D-97: what happened to the cached copy of a file that is in DingTalk. `checked`: what reading the
// file back gave. `removed`: the copy leaves the server, only with the hash that was read back, and only when it is the
// hash on the card. `restored`: the copy was fetched again. `used`: someone opened it. OCS itself only.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { copiesInDingtalk, lockActiveFile, saveCopy } from '../repository.ts';

const file = { fileId: z.uuid() };
const readBackSha256 = z.string().regex(/^[0-9a-f]{64}$/);

export const recordCopy = defineCommand({
  name: 'files.copy.record',
  permission: filesPermissions.recordCopy,
  input: z.discriminatedUnion('event', [
    z.object({ ...file, event: z.literal('used') }),
    z.object({ ...file, event: z.literal('checked'), state: z.enum(['changed', 'damaged', 'gone']) }),
    z.object({ ...file, event: z.literal('removed'), readBackSha256 }),
    z.object({ ...file, event: z.literal('restored'), readBackSha256 }),
  ]),
  describe: (i) => `Cached copy of file ${i.fileId}: ${i.event}`,
  handle: async (ctx, i) => {
    // The lock keeps two events of one file in order.
    if (!(await lockActiveFile(ctx.tx, i.fileId))) throw new NotFound('stored_file', i.fileId);
    const [found] = await copiesInDingtalk(ctx.tx, { fileId: i.fileId });
    if (!found) throw new RuleViolation('D-97', 'only a file in its DingTalk folder has a cached copy');
    const { file: f, copy } = found;
    if ('readBackSha256' in i && i.readBackSha256 !== f.sha256)
      throw new RuleViolation('D-97', 'the file read back from DingTalk is not the file on the card');
    if (i.event === 'removed' && copy?.removedAt) throw new Conflict('this copy is already removed');
    const before = copy ?? {
      ...{ fileId: f.id, clientId: f.clientId },
      ...{ usedAt: null, checkedAt: null, checkState: null, removedAt: null, removedSha256: null },
    };
    const after = {
      ...before,
      ...(i.event === 'used'
        ? { usedAt: ctx.now }
        : i.event === 'checked'
          ? { checkedAt: ctx.now, checkState: i.state } // a removed copy stays removed
          : {
              ...{ checkedAt: ctx.now, checkState: 'same' as const },
              ...(i.event === 'removed'
                ? { removedAt: ctx.now, removedSha256: i.readBackSha256 }
                : { removedAt: null, removedSha256: null, usedAt: ctx.now }),
            }),
    };
    await saveCopy(ctx.tx, after);
    ctx.emit('files.copy.recorded', { fileId: f.id, event: i.event, state: after.checkState }, f.clientId);
    return {
      result: { fileId: f.id, removed: after.removedAt !== null },
      audit: { objectType: 'file_copy', objectId: f.id, clientId: f.clientId, before: copy, after },
    };
  },
});

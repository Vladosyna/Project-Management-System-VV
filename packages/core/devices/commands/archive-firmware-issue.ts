// devices.firmwareIssue.archive — I9 (D-58): a known problem that is solved or was wrong, with the reason. Archived, never
// deleted; the actions it raised go away with the next alert run (R47).
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { archiveIssueRow } from '../repository.ts';

export const archiveFirmwareIssue = defineCommand({
  name: 'devices.firmwareIssue.archive',
  permission: devicesPermissions.archiveFirmwareIssue,
  input: z.object({ issueId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Archive known issue ${i.issueId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await archiveIssueRow(ctx.tx, i.issueId, ctx.now);
    if (!row) throw new NotFound('firmware_issue', i.issueId);
    ctx.emit('devices.firmwareIssue.archived', { issueId: row.id }, null);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'firmware_issue',
        objectId: row.id,
        clientId: null,
        before: null,
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});

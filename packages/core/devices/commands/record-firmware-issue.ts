// devices.firmwareIssue.record — D-31: R&D records a known problem of one firmware version of one model, or of a batch by
// the start of its SNs, whatever the firmware (I9, D-58), once;
// every project with a matching device then shows it. Reference data, not client data; never shown to clients.
import { z } from 'zod';
import { defineCommand, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { insertFirmwareIssue } from '../repository.ts';
import { ANY_FIRMWARE } from '../rules/known-issue.ts';

export const recordFirmwareIssue = defineCommand({
  name: 'devices.firmwareIssue.record',
  permission: devicesPermissions.recordFirmwareIssue,
  input: z.object({
    model: z.string().trim().min(1).max(50),
    /** One version; left out for a batch, whatever its firmware. */
    firmware: z.string().trim().min(1).max(100).optional(),
    /** I9: the start of the SNs of the batch. */
    snPrefix: z.string().trim().min(3).max(50).optional(),
    summary: z.string().trim().min(1).max(500),
    severity: z.enum(['info', 'degraded', 'critical']),
    /** Where it is documented: release note, case number, ticket. No secrets, no client data. */
    source: z.string().trim().min(1).max(300).optional(),
  }),
  describe: (i) =>
    `Record a ${i.severity} issue of ${i.model} ${i.snPrefix ? `SN ${i.snPrefix}…` : `firmware ${i.firmware ?? ''}`}`,
  handle: async (ctx, i) => {
    if (!i.firmware && !i.snPrefix)
      throw new ValidationFailed([{ path: 'firmware', message: 'the firmware or the start of the SN' }]);
    const row = {
      id: ctx.newId(),
      model: i.model,
      firmware: i.firmware ?? ANY_FIRMWARE,
      snPrefix: i.snPrefix ?? null,
      summary: i.summary,
      severity: i.severity,
      source: i.source ?? null,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertFirmwareIssue(ctx.tx, row);
    ctx.emit(
      'devices.firmwareIssue.recorded',
      { issueId: row.id, model: row.model, firmware: row.firmware },
      null,
    );
    return {
      result: { id: row.id },
      audit: { objectType: 'firmware_issue', objectId: row.id, clientId: null, before: null, after: row },
    };
  },
});

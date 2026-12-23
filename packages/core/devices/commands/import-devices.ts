// devices.device.import — E4 AC2: register or update the devices of one project from a list. The same list again changes
// nothing. Rows that cannot be taken over are reported and left out; nothing is removed because it is missing in the list.
// One audit event for the list, with its source and the old values.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { importRows, planImport } from '../device-import.ts';
import { devicesPermissions } from '../permissions.ts';
import { confirmDevice, findActiveSite, importedDevices, insertDevices } from '../repository.ts';

export const importDevices = defineCommand({
  name: 'devices.device.import',
  permission: devicesPermissions.importDevices,
  input: z.object({
    siteId: z.uuid(),
    rows: importRows,
    /** The packing list or as-built it comes from. */
    source: z.string().trim().min(3).max(300),
  }),
  describe: (i) => `Import ${String(i.rows.length)} devices on site ${i.siteId} from ${i.source}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'devices.device.import (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const project = await findActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const known = await importedDevices(
      ctx.tx,
      i.rows.map((r) => r.sn),
    );
    const plan = planImport(project.id, i.rows, known);
    const rows = plan.flatMap((p, n) =>
      p.outcome === 'new'
        ? [
            {
              ...p.values,
              id: ctx.newId(),
              clientId: project.clientId,
              siteId: project.id,
              sn: p.sn,
              model: p.values.model ?? '',
              status: i.rows[n]?.status ?? ('planned' as const),
              createdAt: ctx.now,
              registeredAt: ctx.now,
            },
          ]
        : [],
    );
    await insertDevices(ctx.tx, rows);
    for (const p of plan)
      if (p.outcome === 'changed' && p.deviceId)
        await confirmDevice(ctx.tx, p.deviceId, { ...p.values, registeredAt: ctx.now });
    for (const r of rows)
      ctx.emit(
        'devices.device.registered',
        { deviceId: r.id, siteId: project.id, sn: r.sn },
        project.clientId,
      );
    const count = (o: string) => plan.filter((p) => p.outcome === o).length;
    const refused = plan.flatMap((p) => (p.reason ? [{ sn: p.sn, reason: p.reason }] : []));
    return {
      result: { added: rows.length, changed: count('changed'), unchanged: count('unchanged'), refused },
      audit: {
        objectType: 'site',
        objectId: project.id,
        clientId: project.clientId,
        before: plan.filter((p) => p.outcome === 'changed').map((p) => ({ sn: p.sn, changes: p.changes })),
        after: { source: i.source, added: rows.map((r) => r.sn), refused },
      },
    };
  },
});

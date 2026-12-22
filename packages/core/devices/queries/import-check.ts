// devices.deviceImport.check — E4 AC2, the dry run: what importing this list would do, row by row. Changes nothing.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { importRows, planImport } from '../device-import.ts';
import { devicesPermissions } from '../permissions.ts';
import { findActiveSite, importedDevices } from '../repository.ts';

export const checkDeviceImport = defineQuery({
  name: 'devices.deviceImport.check',
  permission: devicesPermissions.checkDeviceImport,
  input: z.object({ siteId: z.uuid(), rows: importRows }),
  handle: async (ctx, i) => {
    const project = await findActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const known = await importedDevices(
      ctx.tx,
      i.rows.map((r) => r.sn),
    );
    return planImport(project.id, i.rows, known).map(({ sn, outcome, changes, reason }) => ({
      sn,
      outcome,
      changes,
      reason,
    }));
  },
});

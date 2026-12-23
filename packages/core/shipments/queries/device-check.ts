// shipments.deviceCheck.read — E4 AC3, roadmap January "registry reconciliation report": every store where the device
// list in OCS, the device platform and the arrived shipments do not agree, device by device. Read only: it is worked
// out from the records each time, so a finding goes when the records agree. Closed stores are left out. Internal only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { arrivedDevices, checkedStores, listedDevices } from '../repository.ts';
import { deviceFindings } from '../rules/device-check.ts';

export const deviceCheck = defineQuery({
  name: 'shipments.deviceCheck.read',
  permission: shipmentsPermissions.deviceCheck,
  input: z.object({}),
  handle: async (ctx) => {
    const stores = await checkedStores(ctx.tx);
    const arrived = await arrivedDevices(ctx.tx);
    const findings = deviceFindings({ devices: await listedDevices(ctx.tx), arrived });
    return {
      checked: stores.length,
      /** Linked to a mall of the platform: only there can the platform be compared. */
      withPlatform: stores.filter((s) => s.platformRef !== null).length,
      /** D-81: arrived with a shipment for several stores, not installed or registered at one yet. */
      waiting: arrived.flatMap(({ siteId, sn, deviceId, awb, clientCode }) =>
        siteId === null ? [{ code: sn ?? deviceId ?? '', awb, clientCode }] : [],
      ),
      stores: stores.flatMap((s) => {
        const mine = findings.filter((f) => f.siteId === s.siteId);
        if (mine.length === 0) return [];
        return [
          {
            siteId: s.siteId,
            projectId: s.projectId,
            name: s.name,
            clientCode: s.clientCode,
            findings: mine.map(({ kind, code, model, awb, otherStore }) => ({
              kind,
              code,
              model,
              awb,
              otherStore,
            })),
          },
        ];
      }),
    };
  },
});

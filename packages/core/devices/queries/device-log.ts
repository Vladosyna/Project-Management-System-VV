// devices.deviceLog.read — D-76: everything known about one device in one place: what it is, its log with the photos and
// files of each entry, and its accuracy tests with the verdict by the client's threshold. By serial number within the client,
// so what was done at an earlier store of the client stays readable. Staff only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  activeDevicesWithSn,
  findActiveSite,
  logOfDevice,
  testsOfDevice,
  thresholdsOf,
} from '../repository.ts';
import { accuracyPercent, verdict } from '../rules/accuracy.ts';

export const deviceLog = defineQuery({
  name: 'devices.deviceLog.read',
  permission: devicesPermissions.deviceLog,
  input: z.object({ siteId: z.uuid(), sn: z.string().trim().min(1).max(100) }),
  handle: async (ctx, i) => {
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const device = (await activeDevicesWithSn(ctx.tx, i.sn)).find((d) => d.siteId === store.id);
    if (!device) throw new NotFound('device on this store', i.sn);
    const { records, files } = await logOfDevice(ctx.tx, store.clientId, device.sn);
    const limits = await thresholdsOf(ctx.tx, store.clientId);
    return {
      projectId: store.projectId,
      sn: device.sn,
      records: records.map((r) => ({
        ...r,
        happenedAt: r.happenedAt.toISOString(),
        files: files
          .filter((f) => f.ownerId === r.id)
          .map((f) => ({ id: f.id, name: f.name, mimeType: f.mimeType })),
      })),
      tests: (await testsOfDevice(ctx.tx, store.clientId, device.sn)).map((x) => {
        const percent = accuracyPercent(x);
        const min = limits.find((y) => y.metric === x.metric)?.minPercent;
        return {
          ...x,
          windowFrom: x.windowFrom.toISOString(),
          windowTo: x.windowTo.toISOString(),
          percent,
          verdict: verdict(percent, min === undefined ? null : Number(min)),
        };
      }),
    };
  },
});

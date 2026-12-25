// devices.deviceGaps.read — the open stores whose cameras need a look (D-98): offline, or known only to the platform or
// only to OCS, by the last reading of the device platform. Counts only; the cameras themselves are on the store's page.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { devicesOfOpenSites } from '../repository.ts';
import { deviceGaps } from '../rules/device-gaps.ts';

export const deviceGapsOfStores = defineQuery({
  name: 'devices.deviceGaps.read',
  permission: devicesPermissions.deviceGaps,
  input: z.object({}),
  handle: async (ctx) => {
    const rows = await devicesOfOpenSites(ctx.tx);
    return [...new Set(rows.map((r) => r.siteId))].flatMap((siteId) => {
      const mine = rows.filter((r) => r.siteId === siteId);
      const gaps = deviceGaps(mine);
      return gaps ? [{ siteId, projectId: mine[0]?.projectId ?? '', ...gaps }] : [];
    });
  },
});

// devices.batchIssues.read — I9, R47 (D-58): per active store, its devices from a batch with a known problem; "info" does
// not ask anybody to act. For the hourly alert run; the system actor only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { activeFirmwareIssues, devicesOfActiveStores } from '../repository.ts';
import { concerns } from '../rules/known-issue.ts';

export const batchIssues = defineQuery({
  name: 'devices.batchIssues.read',
  permission: devicesPermissions.batchIssues,
  input: z.object({}),
  handle: async (ctx) => {
    const issues = (await activeFirmwareIssues(ctx.tx)).filter((x) => x.snPrefix && x.severity !== 'info');
    const stores = new Map<
      string,
      { siteId: string; projectId: string; sns: string[]; summaries: string[] }
    >();
    for (const d of await devicesOfActiveStores(ctx.tx)) {
      const store = stores.get(d.siteId) ?? {
        siteId: d.siteId,
        projectId: d.projectId,
        sns: [],
        summaries: [],
      };
      stores.set(d.siteId, store);
      const found = issues.filter((x) => concerns(x, d));
      if (found.length > 0) store.sns.push(d.sn);
      for (const x of found) if (!store.summaries.includes(x.summary)) store.summaries.push(x.summary);
    }
    return [...stores.values()];
  },
});

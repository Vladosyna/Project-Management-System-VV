// devices.accuracy.read — I8 (D-58): one store's accuracy tests, newest first, each with its percent and the verdict by the
// client's threshold in force now. The Accuracy Test Report (CIP-L) is made from it. Staff only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { findActiveSite, testsOfSite, thresholdsOf } from '../repository.ts';
import { accuracyPercent, verdict } from '../rules/accuracy.ts';

export const accuracy = defineQuery({
  name: 'devices.accuracy.read',
  permission: devicesPermissions.accuracy,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const thresholds = (await thresholdsOf(ctx.tx, store.clientId)).map((x) => ({
      metric: x.metric,
      minPercent: Number(x.minPercent),
      sourceRef: x.sourceRef,
    }));
    const tests = (await testsOfSite(ctx.tx, store.id)).map((x) => {
      const percent = accuracyPercent(x);
      const min = thresholds.find((y) => y.metric === x.metric)?.minPercent ?? null;
      return {
        ...x,
        windowFrom: x.windowFrom.toISOString(),
        windowTo: x.windowTo.toISOString(),
        percent,
        verdict: verdict(percent, min),
      };
    });
    return { projectId: store.projectId, clientId: store.clientId, thresholds, tests };
  },
});

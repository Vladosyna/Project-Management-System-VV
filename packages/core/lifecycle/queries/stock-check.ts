// lifecycle.stockCheck.read — R44 (D-59, design/stock-check-and-store-plan.md §4.3): the stores 10 working days or closer
// to their installation and what each is short of: its plan, minus what was sent to it (or to several stores together, D-81) or used there, minus its installer's
// free stock (earlier installations first). The system actor only.
import { z } from 'zod';
import { openInstallers, stockTotals } from '../../installers/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { catalogueItem, plannedItems } from '../../quotations/index.ts';
import { sentShared, sentToStores } from '../../shipments/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, activeStepsOf } from '../repository.ts';
import { coveredAtStore, stockShortfalls } from '../rules/stock-check.ts';
import { workingDaysToInstallation } from './installation-countdown.ts';

export const stockCheck = defineQuery({
  name: 'lifecycle.stockCheck.read',
  permission: lifecyclePermissions.stockCheck,
  input: z.object({}),
  handle: async (ctx) => {
    const sites = await activeSites(ctx.tx);
    const ids = sites.map((s) => s.id);
    const steps = await activeStepsOf(ctx.tx, ids);
    const plans = await plannedItems(ctx.tx, ids);
    const sent = await sentToStores(ctx.tx, ids);
    const jobs = new Map((await openInstallers(ctx.tx)).map((j) => [j.siteId, j]));
    const { free, used } = await stockTotals(ctx.tx);
    const needs = sites.map((s) => {
      const job = jobs.get(s.id);
      const date = job?.scheduledOn ?? s.plannedInstallationDate;
      const planned = plans.get(s.id) ?? new Map<string, number>();
      const goods = [
        ...sent.filter((g) => g.siteId === s.id).map((g) => ({ name: g.model ?? '', count: g.count })),
        ...used.filter((u) => u.siteId === s.id).map((u) => ({ name: u.itemCode, count: u.quantity })),
      ];
      return {
        siteId: s.id,
        date,
        workingDays: workingDaysToInstallation(date, ctx.now, s.countryCode),
        reached: steps.filter((st) => st.siteId === s.id).map((st) => st.step),
        partnerId: job?.partnerId ?? null,
        planned,
        atStore: coveredAtStore(planned, goods, (code) => catalogueItem(code)?.model),
      };
    });
    const short = stockShortfalls(
      needs,
      new Map(free.map((f) => [`${f.partnerId}:${f.itemCode}`, f.quantity])),
      await sentShared(ctx.tx),
      (code) => catalogueItem(code)?.model,
    );
    return sites.map((s) => ({
      siteId: s.id,
      projectId: s.projectId,
      installationDate: needs.find((n) => n.siteId === s.id)?.date ?? null,
      short: short.get(s.id) ?? [],
    }));
  },
});

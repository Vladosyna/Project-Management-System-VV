// quotations.quotation.draft — D-40/D-41/D-42/D-43, E15 AC2/AC3: a client quotation for a batch of stores of one client and
// country. Formula mode: one line per device model (net price, grossed up by VAT under DDP) and one installation line
// (hours × rate); hours by the time standard over the stores' sensors (G6, G6S, G6 WiFi, B1 — not CBox), an override needs a
// reason; a store's devices default to its active proposal (D-43). A store's own PLANNED pricing (rate, hours, devices;
// D-63, Vlad 22 Dec) goes first, one installation line per rate; pricing as installed is for billing, not used. A draft — OCS never sends (CLAUDE.md §3 rule 4).
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation } from '../../kernel/index.ts';
import { quotationsPermissions } from '../permissions.ts';
import {
  activeConfig,
  activePricingOf,
  countNumbered,
  proposalsOfSites,
  insertQuotation,
  pricesOf,
  sitesOf,
} from '../repository.ts';
import {
  grossUp,
  hoursByRate,
  priced,
  sensorsOf,
  standardHours,
  standardOf,
  type Line,
} from '../rules/quotation.ts';
import { quotedDevices, type PlanLine } from '../rules/plan.ts';

const devices = z.array(
  z.object({ model: z.string().trim().min(1).max(100), count: z.number().int().min(1).max(1000) }),
);

export const draftQuotation = defineCommand({
  name: 'quotations.quotation.draft',
  permission: quotationsPermissions.draftQuotation,
  input: z.object({
    clientId: z.uuid(),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    title: z.string().trim().min(1).max(300),
    issueDate: z.iso.date(),
    stores: z
      .array(
        z.object({
          siteId: z.uuid(),
          scope: z.enum(['partial', 'full']),
          /** Omitted: the store's own planned devices (D-63), else the items of its active proposal (D-43). */
          devices: devices.optional(),
        }),
      )
      .max(200)
      .default([]),
    /** Formula mode: hours as quoted when they differ from the time standard; then a reason is required. */
    quotedHours: z.number().min(0).max(100_000).multipleOf(0.5).optional(),
    hoursReason: z.string().trim().min(1).max(500).optional(),
    installationLabel: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .default('Full on-site installation support and cabling'),
  }),
  describe: (i) => `Draft a quotation for client ${i.clientId} in ${i.countryCode}`,
  handle: async (ctx, i) => {
    const config = await activeConfig(ctx.tx, i.clientId, i.countryCode);
    if (!config) throw new NotFound('quotation settings for this client and country', i.countryCode);
    const vat = config.taxMode === 'ddp_local_vat' ? config.vatRate : null;
    const std = standardOf(config);
    const sites =
      i.stores.length > 0
        ? await sitesOf(
            ctx.tx,
            i.stores.map((s) => s.siteId),
          )
        : [];
    const nameOf = (id: string) => sites.find((x) => x.id === id)?.projectId ?? id;
    const wrong = i.stores.find((s) => {
      const found = sites.find((x) => x.id === s.siteId);
      return found?.clientId !== i.clientId || found.countryCode !== i.countryCode;
    });
    if (wrong)
      throw new RuleViolation(
        'D-40',
        `store ${nameOf(wrong.siteId)} is not an active site of this client in ${i.countryCode}`,
      );
    const planned = (
      await activePricingOf(
        ctx.tx,
        i.stores.map((s) => s.siteId),
      )
    ).filter((p) => p.basis === 'planned');
    const ownOf = (siteId: string) => planned.find((p) => p.siteId === siteId);
    const proposals = i.stores.some((s) => !s.devices)
      ? await proposalsOfSites(
          ctx.tx,
          i.stores.map((s) => s.siteId),
        )
      : [];
    const stores = i.stores.map((s) => {
      const given = s.devices ?? ownOf(s.siteId)?.devices?.filter((d) => d.count > 0);
      if (given) return { ...s, devices: given };
      const items = proposals.find((p) => p.siteId === s.siteId)?.items as PlanLine[] | undefined;
      if (!items)
        throw new RuleViolation(
          'D-43',
          `store ${nameOf(s.siteId)} has no proposal — record it or give the devices`,
        );
      // D-60: sensors and edge devices by model; accessories are not quoted.
      return { ...s, devices: quotedDevices(items) };
    });

    if (stores.length === 0) throw new RuleViolation('D-40', 'name the stores');
    const empty = stores.find((s) => sensorsOf(s.devices, std) === 0);
    if (empty)
      throw new RuleViolation(
        'D-42',
        `store ${nameOf(empty.siteId)} has no sensors in its proposal or given`,
      );
    const byModel = new Map<string, number>();
    for (const d of stores.flatMap((s) => s.devices))
      byModel.set(d.model, (byModel.get(d.model) ?? 0) + d.count);
    const prices = await pricesOf(ctx.tx, i.clientId, [...byModel.keys()], config.currency);
    const missing = [...byModel.keys()].find((m) => !prices.some((p) => p.model === m));
    if (missing) throw new NotFound(`price of ${missing} in ${config.currency}`, missing);
    const standard = standardHours(stores, std);
    // D-63: each store at its own planned rate and hours, else the client's rate and the time standard.
    const work = hoursByRate(
      stores.map((s) => {
        const own = ownOf(s.siteId);
        return {
          rate: own?.hourlyRate ?? config.hourlyRate,
          hours: own?.hours ? Number(own.hours) : standardHours([s], std),
        };
      }),
    );
    const planHours = Math.round(work.reduce((h, w) => h + w.hours, 0) * 10) / 10;
    const hours = i.quotedHours ?? planHours;
    const [first] = work;
    if (hours !== planHours) {
      if (!i.hoursReason)
        throw new RuleViolation(
          'D-40',
          `hours differ from the ${planHours === standard ? 'time standard' : "stores' planned hours"} (${String(planHours)}); give a reason`,
        );
      if (work.length > 1 || !first)
        throw new RuleViolation(
          'D-63',
          'the stores have different hourly rates; set the hours on each store instead',
        );
      first.hours = hours;
    }
    const reasons = stores.flatMap((s) => {
      const own = ownOf(s.siteId);
      return own ? [`${nameOf(s.siteId)}: ${own.reason}`] : [];
    });
    if (hours !== planHours && i.hoursReason) reasons.unshift(i.hoursReason);
    const lines: Line[] = [
      ...[...byModel].map(([model, count]) => ({
        kind: 'device' as const,
        label: model,
        unitPrice: grossUp(prices.find((p) => p.model === model)?.unitPrice ?? '0', vat),
        units: count,
      })),
      ...work.map((w) => ({
        kind: 'installation' as const,
        label: `${i.installationLabel} ${String(w.hours)} hours`,
        unitPrice: grossUp(w.rate, vat),
        units: w.hours,
      })),
    ];
    const { lines: out, subtotal } = priced(lines);
    const prefix = `${config.numberPrefix}${i.issueDate.replaceAll('-', '')}`;
    const number = `${prefix}${String((await countNumbered(ctx.tx, prefix)) + 1).padStart(2, '0')}`;
    const row = {
      id: ctx.newId(),
      clientId: i.clientId,
      configId: config.id,
      number,
      title: i.title,
      issueDate: i.issueDate,
      lines: out,
      standardHours: String(standard),
      quotedHours: String(hours),
      hoursReason: reasons.length > 0 ? reasons.join('; ') : null,
      currency: config.currency,
      subtotal,
      taxMode: config.taxMode,
      // Reverse charge: the recipient pays; DDP local VAT: inside the prices (D-41) — no separate VAT line.
      vatAmount: '0.00',
      total: subtotal,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    const covered = stores
      .map((s) => ({
        quotationId: row.id,
        clientId: i.clientId,
        siteId: s.siteId,
        sensorCount: sensorsOf(s.devices, std),
        scope: s.scope,
      }))
      .filter((s) => s.sensorCount > 0);
    await insertQuotation(ctx.tx, row, covered);
    ctx.emit('quotations.quotation.drafted', { quotationId: row.id, number }, i.clientId);
    return {
      result: {
        id: row.id,
        number,
        standardHours: standard,
        quotedHours: hours,
        lines: out,
        subtotal,
        total: subtotal,
        taxMode: config.taxMode,
      },
      audit: {
        objectType: 'client_quotation',
        objectId: row.id,
        clientId: i.clientId,
        before: null,
        after: row,
      },
    };
  },
});

// D-85, R49: one fact of a store, several sources, different values. Recording a statement changes no value; it only puts the
// value OCS uses in doubt, so an AI agent may do it. A person settles which value is valid; the statements stay on record. When
// that is not the value OCS uses, the record itself is still changed where it is kept (the plan, the planned date).
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  defineQuery,
  Forbidden,
  NotFound,
  ValidationFailed,
} from '../kernel/index.ts';
import { designSensors, statedSensors, type StatedSensors } from '../quotations/index.ts';
import { lifecyclePermissions } from './permissions.ts';
import {
  FACT_SOURCES,
  factsSettledSince,
  findActiveSite,
  insertStoreFact,
  lockActiveSite,
  settleStoreFacts,
  STORE_FACTS,
  storeFactsOf,
  storesWithOpenFacts,
  type Tx,
} from './repository.ts';
import { factState } from './rules/store-facts.ts';

export { FACT_SOURCES, STORE_FACTS };
type Fact = (typeof STORE_FACTS)[number];
interface Store {
  readonly id: string;
  readonly plannedInstallationDate: string | null;
}

/** The value as it is kept, so that "05" and "5" are the same. */
function parseValue(fact: Fact, value: string): string {
  const parsed =
    fact === 'sensor_count'
      ? z
          .string()
          .regex(/^\d{1,4}$/)
          .transform((v) => String(Number(v)))
          .safeParse(value)
      : z.iso.date().safeParse(value);
  if (!parsed.success)
    throw new ValidationFailed([
      { path: 'value', message: fact === 'sensor_count' ? 'a whole number' : 'a date, YYYY-MM-DD' },
    ]);
  return parsed.data;
}

/** The values OCS uses now: the sensors of the active plan and the planned installation date. */
async function valuesInUse(tx: Tx, stores: readonly Store[]) {
  const sensors = await designSensors(
    tx,
    stores.map((s) => s.id),
  );
  return (store: Store): Record<Fact, string | null> => ({
    sensor_count: sensors.get(store.id)?.toString() ?? null,
    installation_date: store.plannedInstallationDate,
  });
}

/** The sensors behind a stated number: what the sources of that value say, when they say one and the same. */
function typesOf(rows: readonly { readonly value: string; readonly sensors: StatedSensors | null }[]) {
  const said = new Map(
    rows.flatMap((r) =>
      r.sensors ? [[JSON.stringify(r.sensors.map((s) => [s.type, s.count])), r.sensors]] : [],
    ),
  );
  return said.size === 1 ? ([...said.values()][0] ?? null) : null;
}

/** For the tracker and the client report: the stores whose installation date is in doubt. */
export async function datesInDoubt(tx: Tx, stores: readonly Store[]): Promise<Set<string>> {
  const ids = stores.map((s) => s.id);
  const rows = (await storeFactsOf(tx, ids)).filter((r) => r.fact === 'installation_date');
  const inDoubt = (s: Store) =>
    factState(
      s.plannedInstallationDate,
      rows.filter((r) => r.siteId === s.id),
    ) !== 'agreed';
  return new Set(stores.filter(inDoubt).map((s) => s.id));
}

/** For Decisions: one value of a store that sources state otherwise. */
const stated = (
  siteId: string,
  clientId: string,
  value: {
    fact: Fact;
    used: string | null;
    values: readonly string[];
    source: string;
    sensors?: StatedSensors | null;
  },
) => ({
  ...{ kind: 'storeFact', id: `${siteId}:${value.fact}`, clientId, siteId },
  label: `${value.fact} ${value.values.join(' / ')}`,
  stated: value,
});

/** The values that wait for a person to settle them. */
export async function pendingStoreFacts(tx: Tx) {
  const stores = await storesWithOpenFacts(tx);
  const inUse = await valuesInUse(tx, stores);
  const rows = await storeFactsOf(
    tx,
    stores.map((s) => s.id),
  );
  return stores.flatMap((store) => {
    const mine = rows.filter((r) => r.siteId === store.id);
    return STORE_FACTS.flatMap((fact) => {
      const used = inUse(store)[fact];
      const ofFact = mine.filter((r) => r.fact === fact);
      if (factState(used, ofFact) !== 'confirm') return [];
      const open = ofFact.filter((r) => r.settledAt === null && r.value !== used);
      const values = [...new Set(open.map((r) => r.value))];
      const source = [...new Set(open.map((r) => r.sourceRef))].join('; ');
      const sensors = values.length === 1 ? typesOf(open) : null;
      return [stated(store.id, store.clientId, { fact, used, values, source, sensors })];
    });
  });
}

/** What a person settled since then, once for all the statements settled together. */
export async function settledStoreFacts(tx: Tx, since: Date) {
  const done = new Map<string, ReturnType<typeof settledRow>>();
  for (const r of await factsSettledSince(tx, since)) {
    const key = `${r.siteId}:${r.fact}:${r.settledAt?.toISOString() ?? ''}`;
    if (!done.has(key)) done.set(key, settledRow(r));
  }
  return [...done.values()];
}
const settledRow = (r: Awaited<ReturnType<typeof factsSettledSince>>[number]) => ({
  ...stated(r.siteId, r.clientId, {
    fact: r.fact,
    used: r.usedValue,
    values: [r.settledValue ?? r.value],
    source: r.sourceRef,
  }),
  decided: {
    decision: 'confirmed' as const,
    by: r.settledBy ?? '',
    at: r.settledAt?.toISOString() ?? '',
    reason: r.settleReason,
  },
});

export const storeFacts = defineQuery({
  name: 'lifecycle.storeFacts.read',
  permission: lifecyclePermissions.readStoreFacts,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, { siteId }) => {
    const store = await findActiveSite(ctx.tx, siteId);
    if (!store) throw new NotFound('site', siteId);
    const rows = await storeFactsOf(ctx.tx, [siteId]);
    const used = (await valuesInUse(ctx.tx, [store]))(store);
    return STORE_FACTS.map((fact) => {
      const mine = rows.filter((r) => r.fact === fact);
      return {
        fact,
        used: used[fact],
        state: factState(used[fact], mine),
        statements: mine.map((r) => ({
          ...{
            id: r.id,
            value: r.value,
            sensors: r.sensors,
            sourceKind: r.sourceKind,
            sourceRef: r.sourceRef,
            statedOn: r.statedOn,
          },
          ...{ byAgent: r.recordedVia === 'ai', settledValue: r.settledValue, settleReason: r.settleReason },
          settledAt: r.settledAt?.toISOString() ?? null,
        })),
      };
    });
  },
});

export const recordStoreFact = defineCommand({
  name: 'lifecycle.storeFact.record',
  permission: lifecyclePermissions.recordStoreFact,
  input: z.object({
    siteId: z.uuid(),
    fact: z.enum(STORE_FACTS),
    /** A whole number for sensor_count, YYYY-MM-DD for installation_date. */
    value: z.string().trim().min(1).max(200),
    /** For sensor_count: which sensors make up the number, when the source says it. */
    sensors: statedSensors.optional(),
    sourceKind: z.enum(FACT_SOURCES),
    /** Which mail, file or record states it, so that another person finds it. */
    sourceRef: z.string().trim().min(1).max(500),
    /** The day the source states it, not later than today. */
    statedOn: z.iso.date(),
  }),
  describe: (i) => `Record that ${i.sourceRef} states ${i.fact} ${i.value} for site ${i.siteId}`,
  handle: async (ctx, { siteId, value: raw, ...i }) => {
    const store = await lockActiveSite(ctx.tx, siteId);
    if (!store) throw new NotFound('site', siteId);
    const value = parseValue(i.fact, raw);
    if (i.sensors && i.fact !== 'sensor_count')
      throw new ValidationFailed([{ path: 'sensors', message: 'only with sensor_count' }]);
    if (i.sensors && i.sensors.reduce((sum, s) => sum + s.count, 0) !== Number(value))
      throw new ValidationFailed([{ path: 'sensors', message: 'must add up to the value' }]);
    if (i.statedOn > ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'statedOn', message: 'not later than today' }]);
    const used = (await valuesInUse(ctx.tx, [store]))(store)[i.fact];
    const open = (await storeFactsOf(ctx.tx, [siteId])).some(
      (r) => r.fact === i.fact && r.settledAt === null,
    );
    // D-69 (4): the value OCS already has is not stored, unless it speaks for one side of an open question.
    const row = { id: ctx.newId(), clientId: store.clientId, siteId, value, ...i };
    const recordedVia = ctx.actor.via === undefined ? ('web' as const) : ('ai' as const);
    const by = { recordedBy: ctx.actor.id, recordedVia, recordedAt: ctx.now };
    const recorded = (value !== used || open) && (await insertStoreFact(ctx.tx, { ...row, ...by }));
    if (recorded)
      ctx.emit('lifecycle.storeFact.recorded', { siteId, fact: i.fact, value, used }, store.clientId);
    return {
      result: { id: recorded ? row.id : null, used },
      audit: {
        ...{ objectType: 'site', objectId: siteId, clientId: store.clientId, before: { [i.fact]: used } },
        after: { stated: { ...i, value }, alreadyRecorded: !recorded },
      },
    };
  },
});

export const settleStoreFact = defineCommand({
  name: 'lifecycle.storeFact.settle',
  permission: lifecyclePermissions.settleStoreFact,
  input: z.object({
    siteId: z.uuid(),
    fact: z.enum(STORE_FACTS),
    /** The valid value: the one OCS uses or one of the open statements. */
    value: z.string().trim().min(1).max(200),
    reason: z.string().trim().min(1).max(500),
  }),
  describe: (i) => `Settle ${i.fact} of site ${i.siteId} as ${i.value}`,
  handle: async (ctx, { siteId, fact, value: raw, reason }) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'lifecycle.storeFact.settle (a person, not an AI agent; an agent records what a source states)',
      );
    const store = await lockActiveSite(ctx.tx, siteId);
    if (!store) throw new NotFound('site', siteId);
    const value = parseValue(fact, raw);
    const open = (await storeFactsOf(ctx.tx, [siteId])).filter(
      (r) => r.fact === fact && r.settledAt === null,
    );
    if (open.length === 0) throw new Conflict('nothing is open for this value; reload');
    const used = (await valuesInUse(ctx.tx, [store]))(store)[fact];
    if (value !== used && !open.some((r) => r.value === value))
      throw new ValidationFailed([{ path: 'value', message: 'not one of the values stated' }]);
    const set = {
      settledValue: value,
      usedValue: used,
      settledBy: ctx.actor.id,
      settledAt: ctx.now,
      settleReason: reason,
    };
    await settleStoreFacts(
      ctx.tx,
      open.map((r) => r.id),
      set,
    );
    ctx.emit('lifecycle.storeFact.settled', { siteId, fact, value, used }, store.clientId);
    return {
      /** True: OCS still uses another value; change the plan or the planned date. */
      result: { value, changeNeeded: value !== used },
      audit: {
        ...{ objectType: 'site', objectId: siteId, clientId: store.clientId },
        before: { [fact]: used, stated: open.map((r) => ({ value: r.value, source: r.sourceRef })) },
        after: set,
      },
    };
  },
});

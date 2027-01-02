// devices.accuracyTest.import and devices.accuracyPoint.setOut — D-108 (SOP-DEL-04 CIP-L §5 Accuracy Test Report): the tests of a
// store from one sheet, all or none; what is recorded already is left alone, so that the same sheet may come again with new rows.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  ACCURACY_METRICS,
  archivePointOut,
  findActiveSite,
  insertAccuracyTests,
  insertPointOut,
  pointsOut,
  snsOfSite,
  testsOfSite,
} from '../repository.ts';

const count = z.number().int().min(0).max(10_000_000);
const sheetRow = z.object({
  /** The counting point, or for gender and age the store, as on the sheet; without it the sensor is named. */
  place: z.string().trim().min(1).max(200).nullable().default(null),
  sn: z.string().trim().min(1).max(100).nullable().default(null),
  level: z.enum(['L1', 'L2', 'LD']).nullable().default(null),
  metric: z.enum(ACCURACY_METRICS),
  windowFrom: z.iso.datetime({ offset: true }),
  windowTo: z.iso.datetime({ offset: true }),
  systemCount: count,
  manualCount: count.min(1),
  /** Fewer people passed than the level asks for; the whole window was counted. */
  lowTraffic: z.boolean().default(false),
  /** One more test of the same point: true sums it with the one before, false takes its place. */
  adds: z.boolean().default(false),
  /** Gender and age: the counts per class; LD always has them. */
  classes: z
    .array(z.object({ name: z.string().trim().min(1).max(30), system: count, manual: count }))
    .min(2)
    .max(12)
    .nullable()
    .default(null),
  note: z.string().trim().min(1).max(1000).nullable().default(null),
});

export const importAccuracyTests = defineCommand({
  name: 'devices.accuracyTest.import',
  permission: devicesPermissions.importAccuracyTests,
  input: z.object({
    siteId: z.uuid(),
    /** The sheet it comes from. */
    source: z.string().trim().min(3).max(300),
    tests: z.array(sheetRow).min(1).max(500),
  }),
  describe: (i) => `Record ${String(i.tests.length)} accuracy tests from ${i.source}`,
  handle: async (ctx, i) => {
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const sns = new Map((await snsOfSite(ctx.tx, store.id)).map((sn) => [sn.toUpperCase(), sn]));
    const wrong = i.tests.flatMap((x, n) => {
      const bad = (field: string, message: string) => [{ path: `tests.${String(n)}.${field}`, message }];
      const at = x.place ?? x.sn;
      if (!at) return bad('place', 'the counting point or the sensor');
      if (x.sn && !sns.has(x.sn.toUpperCase())) return bad('sn', `${at}: ${x.sn} is not on this store`);
      if (new Date(x.windowTo) <= new Date(x.windowFrom)) return bad('windowTo', `${at}: after the start`);
      if (new Date(x.windowTo) > ctx.now) return bad('windowTo', `${at}: not in the future`);
      return x.level === 'LD' && (x.metric === 'gender' || x.metric === 'age') && !x.classes
        ? bad('classes', `${at}: the counts per class`)
        : [];
    });
    if (wrong.length > 0) throw new ValidationFailed(wrong);
    interface Keyed {
      place: string | null;
      sn: string | null;
      metric: string;
      level: string | null;
    }
    const keyOf = (x: Keyed, from: Date, to: Date) =>
      JSON.stringify([(x.place ?? x.sn)?.toLowerCase(), x.metric, x.level, from.getTime(), to.getTime()]);
    const known = new Set(
      (await testsOfSite(ctx.tx, store.id)).map((x) => keyOf(x, x.windowFrom, x.windowTo)),
    );
    const rows = i.tests.flatMap((x) => {
      const [windowFrom, windowTo] = [new Date(x.windowFrom), new Date(x.windowTo)];
      const key = keyOf(x, windowFrom, windowTo);
      if (known.has(key)) return [];
      known.add(key);
      const sn = x.sn ? (sns.get(x.sn.toUpperCase()) ?? null) : null;
      const row = { ...x, id: ctx.newId(), clientId: store.clientId, siteId: store.id, sn };
      return [{ ...row, windowFrom, windowTo, testedBy: ctx.actor.id, createdAt: ctx.now }];
    });
    await insertAccuracyTests(ctx.tx, rows);
    const result = { recorded: rows.length, known: i.tests.length - rows.length };
    ctx.emit('devices.accuracyTest.imported', { siteId: store.id, ...result }, store.clientId);
    return {
      result,
      audit: {
        objectType: 'site',
        objectId: store.id,
        clientId: store.clientId,
        before: null,
        after: { source: i.source, ...result, testIds: rows.map((r) => r.id) },
      },
    };
  },
});

export const setPointOut = defineCommand({
  name: 'devices.accuracyPoint.setOut',
  permission: devicesPermissions.setPointOut,
  input: z.object({
    siteId: z.uuid(),
    place: z.string().trim().min(1).max(200),
    /** In words the client reads: store closed, sensor taken down for the renovation. Null: it is back in operation. */
    reason: z.string().trim().min(3).max(300).nullable(),
  }),
  describe: (i) =>
    `${i.place}: ${i.reason === null ? 'in operation again' : `not in operation (${i.reason})`}`,
  handle: async (ctx, i) => {
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const old = (await pointsOut(ctx.tx, store.id)).find(
      (p) => p.place.toLowerCase() === i.place.toLowerCase(),
    );
    if (old ? old.reason === i.reason : i.reason === null) throw new Conflict('this is already recorded');
    if (old) await archivePointOut(ctx.tx, old.id, ctx.now);
    const id = ctx.newId();
    const at = { clientId: store.clientId, siteId: store.id, recordedBy: ctx.actor.id, createdAt: ctx.now };
    if (i.reason !== null) await insertPointOut(ctx.tx, { id, ...at, place: i.place, reason: i.reason });
    ctx.emit('devices.accuracyPoint.setOut', { siteId: store.id, out: i.reason !== null }, store.clientId);
    return {
      result: { out: i.reason !== null },
      audit: {
        objectType: 'accuracy_point_out',
        objectId: i.reason === null && old ? old.id : id,
        clientId: store.clientId,
        before: old ? { place: old.place, reason: old.reason } : null,
        after: { place: i.place, reason: i.reason },
      },
    };
  },
});

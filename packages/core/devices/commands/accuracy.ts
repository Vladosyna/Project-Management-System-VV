// devices.accuracyTest.record / archive and devices.accuracyThreshold.set — I8 (D-58; CIP-L Accuracy Test Report): one
// comparison of a counting point with a manual count, and what a client accepts per metric. A wrong entry is archived with
// its reason, a new threshold replaces the old one; nothing is deleted.
import { z } from 'zod';
import { defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  ACCURACY_METRICS,
  activeClient,
  activeDevicesWithSn,
  archiveAccuracyTest,
  archiveThreshold,
  caseOfSite,
  findActiveSite,
  insertAccuracyTest,
  insertThreshold,
  lockAccuracyTest,
} from '../repository.ts';
import { accuracyPercent } from '../rules/accuracy.ts';

const count = z.number().int().min(0).max(10_000_000);

export const recordAccuracyTest = defineCommand({
  name: 'devices.accuracyTest.record',
  permission: devicesPermissions.recordAccuracyTest,
  input: z.object({
    siteId: z.uuid(),
    /** The device of the counting point, registered on this store. */
    sn: z.string().trim().min(1).max(100),
    metric: z.enum(ACCURACY_METRICS),
    windowFrom: z.iso.datetime({ offset: true }),
    windowTo: z.iso.datetime({ offset: true }),
    systemCount: count,
    /** By hand or from the video; above 0. */
    manualCount: count.min(1),
    note: z.string().trim().min(1).max(1000).optional(),
    /** The case a client's doubt opened, if any. */
    caseId: z.uuid().optional(),
  }),
  describe: (i) => `Record an accuracy test of ${i.sn}: ${i.metric}`,
  handle: async (ctx, i) => {
    const [from, to] = [new Date(i.windowFrom), new Date(i.windowTo)];
    if (to <= from) throw new ValidationFailed([{ path: 'windowTo', message: 'after the start' }]);
    if (to > ctx.now) throw new ValidationFailed([{ path: 'windowTo', message: 'not in the future' }]);
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const device = (await activeDevicesWithSn(ctx.tx, i.sn)).find((d) => d.siteId === store.id);
    if (!device) throw new NotFound('device on this store', i.sn);
    if (i.caseId && !(await caseOfSite(ctx.tx, i.caseId, store.id))) throw new NotFound('case', i.caseId);
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      sn: device.sn,
      metric: i.metric,
      windowFrom: from,
      windowTo: to,
      systemCount: i.systemCount,
      manualCount: i.manualCount,
      note: i.note ?? null,
      caseId: i.caseId ?? null,
      testedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertAccuracyTest(ctx.tx, row);
    ctx.emit('devices.accuracyTest.recorded', { testId: row.id, siteId: store.id }, store.clientId);
    return {
      result: { id: row.id, percent: accuracyPercent(row) },
      audit: {
        objectType: 'accuracy_test',
        objectId: row.id,
        clientId: store.clientId,
        before: null,
        after: row,
      },
    };
  },
});

export const archiveTest = defineCommand({
  name: 'devices.accuracyTest.archive',
  permission: devicesPermissions.archiveAccuracyTest,
  input: z.object({ testId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Archive accuracy test ${i.testId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockAccuracyTest(ctx.tx, i.testId);
    if (!row) throw new NotFound('accuracy_test', i.testId);
    await archiveAccuracyTest(ctx.tx, row.id, ctx.now);
    ctx.emit('devices.accuracyTest.archived', { testId: row.id, siteId: row.siteId }, row.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'accuracy_test',
        objectId: row.id,
        clientId: row.clientId,
        before: row,
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});

export const setAccuracyThreshold = defineCommand({
  name: 'devices.accuracyThreshold.set',
  permission: devicesPermissions.setAccuracyThreshold,
  input: z.object({
    clientId: z.uuid(),
    metric: z.enum(ACCURACY_METRICS),
    minPercent: z.number().min(1).max(100).multipleOf(0.01),
    /** Where the client agreed it: contract clause, message, acceptance criteria (SOP-DEL-01 A6). */
    sourceRef: z.string().trim().min(3).max(300),
  }),
  describe: (i) => `Set the accuracy a client accepts for ${i.metric}: ${String(i.minPercent)} %`,
  handle: async (ctx, i) => {
    if (!(await activeClient(ctx.tx, i.clientId))) throw new NotFound('client', i.clientId);
    const before = await archiveThreshold(ctx.tx, i.clientId, i.metric, ctx.now);
    const row = {
      id: ctx.newId(),
      clientId: i.clientId,
      metric: i.metric,
      minPercent: String(i.minPercent),
      sourceRef: i.sourceRef,
      setBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertThreshold(ctx.tx, row);
    ctx.emit('devices.accuracyThreshold.set', { metric: i.metric }, i.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'accuracy_threshold',
        objectId: row.id,
        clientId: i.clientId,
        before: before ?? null,
        after: row,
      },
    };
  },
});

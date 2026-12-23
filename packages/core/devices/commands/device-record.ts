// devices.deviceRecord.add / archive — D-76: the log of one device. An engineer writes what was calibrated, tested or seen on
// it and when; photos and files are attached to the entry (files.file.store, owner "device_record"). An entry is never
// edited: a wrong one is taken back with its reason and stays in the audit log.
import { z } from 'zod';
import { defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  activeDevicesWithSn,
  archiveDeviceRecord,
  DEVICE_RECORD_KINDS,
  findActiveSite,
  insertDeviceRecord,
  lockDeviceRecord,
} from '../repository.ts';

export const addDeviceRecord = defineCommand({
  name: 'devices.deviceRecord.add',
  permission: devicesPermissions.addDeviceRecord,
  input: z.object({
    siteId: z.uuid(),
    /** A device registered on this store. */
    sn: z.string().trim().min(1).max(100),
    kind: z.enum(DEVICE_RECORD_KINDS),
    /** When it was done on the device. */
    happenedAt: z.iso.datetime({ offset: true }),
    note: z.string().trim().min(3).max(4000),
  }),
  describe: (i) => `Add to the log of ${i.sn}: ${i.kind}`,
  handle: async (ctx, i) => {
    const happenedAt = new Date(i.happenedAt);
    if (happenedAt > ctx.now)
      throw new ValidationFailed([{ path: 'happenedAt', message: 'not in the future' }]);
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    const device = (await activeDevicesWithSn(ctx.tx, i.sn)).find((d) => d.siteId === store.id);
    if (!device) throw new NotFound('device on this store', i.sn);
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      sn: device.sn,
      kind: i.kind,
      happenedAt,
      note: i.note,
      recordedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertDeviceRecord(ctx.tx, row);
    ctx.emit('devices.deviceRecord.added', { recordId: row.id, siteId: store.id }, store.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'device_record',
        objectId: row.id,
        clientId: store.clientId,
        before: null,
        after: row,
      },
    };
  },
});

export const takeBackDeviceRecord = defineCommand({
  name: 'devices.deviceRecord.archive',
  permission: devicesPermissions.archiveDeviceRecord,
  input: z.object({ recordId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Take back device log entry ${i.recordId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockDeviceRecord(ctx.tx, i.recordId);
    if (!row) throw new NotFound('device_record', i.recordId);
    await archiveDeviceRecord(ctx.tx, row.id, ctx.now);
    ctx.emit('devices.deviceRecord.archived', { recordId: row.id, siteId: row.siteId }, row.clientId);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'device_record',
        objectId: row.id,
        clientId: row.clientId,
        before: row,
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});

// D-81: a camera from a shipment is first known at a store when it is installed there. It is put on the store's device list as
// installed, in the transaction of the command that installs it. R6: a serial number is on one active device only.
import { RuleViolation, type CommandContext } from '../kernel/index.ts';
import { activeDevicesWithSn, insertDevice } from './repository.ts';

/** The id of the device: the one the client already has with this serial number, or a new one on the store's list. */
export async function deviceForInstallation(
  ctx: CommandContext,
  found: { siteId: string; clientId: string; sn: string; model: string; mac: string | null },
): Promise<string> {
  const active = (await activeDevicesWithSn(ctx.tx, found.sn))[0];
  if (active && active.clientId !== found.clientId)
    throw new RuleViolation('R6', `serial number ${found.sn} is on the device list of ${active.projectId}`);
  if (active) return active.id;
  const id = ctx.newId();
  const row = { ...found, id, status: 'installed' as const, createdAt: ctx.now, registeredAt: ctx.now };
  await insertDevice(ctx.tx, row);
  ctx.emit('devices.device.registered', { deviceId: id, siteId: row.siteId, sn: row.sn }, row.clientId);
  return id;
}

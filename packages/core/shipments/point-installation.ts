import type { CommandContext } from '../kernel/index.ts';
import { insertMovement } from './repository.ts';

export async function recordPointInstallation(
  ctx: CommandContext,
  point: { sn: string; siteId: string; clientId: string; pointId: string; note: string | null },
) {
  const row = {
    ...point,
    id: ctx.newId(),
    purpose: 'installation' as const,
    recordedVia: 'web' as const,
    recordedBy: ctx.actor.id,
    recordedAt: ctx.now,
  };
  await insertMovement(ctx.tx, row);
  ctx.emit('shipments.device.moved', { sn: row.sn, purpose: row.purpose, siteId: row.siteId }, row.clientId);
  return row;
}

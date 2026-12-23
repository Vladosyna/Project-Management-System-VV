// D-83 (3): the installer read the label of a camera at its point; the PM confirms, and only then is the camera installed, by the
// same rules as when the PM links it (D-67, D-81). A refusal carries its reason, which the installer sees.
import { z } from 'zod';
import { lockReading, openReadingsOfSite, settleReading } from '../installers/index.ts';
import {
  Conflict,
  defineCommand,
  defineQuery,
  Forbidden,
  NotFound,
  type CommandContext,
} from '../kernel/index.ts';
import { activePoints, activeProposal } from './installation/repository.ts';
import { installDevice } from './installation-points.ts';
import { lifecyclePermissions } from './permissions.ts';
import { lockActiveSite } from './repository.ts';

export const installerReadings = defineQuery({
  name: 'lifecycle.installerReadings.read',
  permission: lifecyclePermissions.readInstallerReadings,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, { siteId }) => {
    const proposal = await activeProposal(ctx.tx, siteId);
    const points = proposal ? await activePoints(ctx.tx, proposal.id) : [];
    const open = await openReadingsOfSite(ctx.tx, siteId);
    return {
      readings: points.flatMap(({ id, pointNo, model, location }) =>
        open
          .filter((r) => r.pointId === id)
          .map((r) => ({
            ...{ id: r.id, pointNo, model, location, code: r.code, note: r.note },
            readAt: r.createdAt.toISOString(),
          })),
      ),
    };
  },
});

/** The reading, while it is open and the newest of its point. The store is locked first, as for every change of the plan. */
async function openReading(ctx: CommandContext, siteId: string, id: string) {
  if (ctx.actor.via !== undefined) throw new Forbidden('a person settles what an installer read');
  if (!(await lockActiveSite(ctx.tx, siteId))) throw new NotFound('site', siteId);
  const reading = await lockReading(ctx.tx, id);
  if (reading?.siteId !== siteId) throw new NotFound('installer reading', id);
  if (!(await openReadingsOfSite(ctx.tx, siteId)).some((r) => r.id === id))
    throw new Conflict('The reading was settled or replaced by a newer one');
  return reading;
}

const settledBy = (ctx: CommandContext) => ({ settledBy: ctx.actor.id, settledAt: ctx.now });

export const confirmReading = defineCommand({
  name: 'lifecycle.installerReading.confirm',
  permission: lifecyclePermissions.confirmReading,
  input: z.object({ siteId: z.uuid(), readingId: z.uuid() }),
  describe: (i) => `Confirm installer reading ${i.readingId}`,
  handle: async (ctx, { siteId, readingId }) => {
    const reading = await openReading(ctx, siteId, readingId);
    const proposal = await activeProposal(ctx.tx, siteId, true);
    const points = proposal ? await activePoints(ctx.tx, proposal.id) : [];
    const point = points.find((p) => p.id === reading.pointId);
    if (!point) throw new Conflict('The point is no longer in the active proposal');
    const { code, note, clientId } = reading;
    const installed = await installDevice(ctx, points, point, { deviceId: null, code, note });
    await settleReading(ctx.tx, readingId, { outcome: 'confirmed', ...settledBy(ctx) });
    return {
      result: { id: readingId },
      audit: {
        ...{ objectType: 'installer_reading', objectId: readingId, clientId, before: reading },
        after: { outcome: 'confirmed', installed },
      },
    };
  },
});

export const refuseReading = defineCommand({
  name: 'lifecycle.installerReading.refuse',
  permission: lifecyclePermissions.refuseReading,
  input: z.object({ siteId: z.uuid(), readingId: z.uuid(), reason: z.string().trim().min(1).max(500) }),
  describe: (i) => `Refuse installer reading ${i.readingId}`,
  handle: async (ctx, { siteId, readingId, reason }) => {
    const reading = await openReading(ctx, siteId, readingId);
    const settled = { outcome: 'refused' as const, settledReason: reason, ...settledBy(ctx) };
    await settleReading(ctx.tx, readingId, settled);
    const { clientId } = reading;
    return {
      result: { id: readingId },
      audit: {
        ...{ objectType: 'installer_reading', objectId: readingId, clientId, before: reading },
        after: settled,
      },
    };
  },
});

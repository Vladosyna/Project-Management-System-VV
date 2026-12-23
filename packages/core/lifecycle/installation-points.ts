import {
  InstallAtPointInput,
  InstallationPointInput,
  InstallationPointRevision,
  type InstallationWorkbench,
} from '@ocs/contracts';
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  defineQuery,
  Forbidden,
  grantOf,
  NotFound,
  RuleViolation,
  ValidationFailed,
  type CommandContext,
} from '../kernel/index.ts';
import { activeZonesOf, deviceForInstallation } from '../devices/index.ts';
import { proposedSensorModels } from '../quotations/index.ts';
import { readCodes, recordPointInstallation } from '../shipments/index.ts';
import { lifecyclePermissions } from './permissions.ts';
import { findActiveSite, lockActiveSite } from './repository.ts';
import { installationPointView } from './installation/point-view.ts';
import {
  activeProposal,
  activePoints,
  clientDevices,
  installationJob,
  latestDeviceMovement,
  latestMovements,
  lockDevice,
  pointMovements,
  platformExceptions,
  savePoint,
  siteShipments,
  type PointRow,
} from './installation/repository.ts';

export const installationPoints = defineQuery({
  name: 'lifecycle.installationPoints.read',
  permission: lifecyclePermissions.readInstallationPoints,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, { siteId }): Promise<InstallationWorkbench> => {
    const site = await findActiveSite(ctx.tx, siteId);
    if (!site) throw new NotFound('site', siteId);
    const proposal = await activeProposal(ctx.tx, siteId);
    const job = await installationJob(ctx.tx, siteId);
    const editRoles = grantOf(lifecyclePermissions.saveInstallationPoint)?.roles ?? [];
    const canEdit = ctx.actor.via === undefined && ctx.actor.roles.some((role) => editRoles.includes(role));
    const zones = (await activeZonesOf(ctx.tx, siteId))
      .map(({ id, kind, name, platformRef }) => ({ id, kind, name, planned: platformRef === null }))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!proposal) return { proposal: null, points: [], zones, devices: [], canEdit, job };
    const rows = await activePoints(ctx.tx, proposal.id);
    const movements = await pointMovements(
      ctx.tx,
      rows.map(({ id }) => id),
    );
    const devices = await clientDevices(ctx.tx, site.clientId);
    const points = installationPointView({
      rows,
      movements,
      devices,
      siteId,
      latest: await latestMovements(
        ctx.tx,
        movements.map(({ sn }) => sn),
      ),
      shipments: await siteShipments(ctx.tx, siteId),
      platform: await platformExceptions(ctx.tx, site.clientId, siteId),
      overdue: Boolean(
        site.plannedInstallationDate && site.plannedInstallationDate < ctx.now.toISOString().slice(0, 10),
      ),
    });
    return {
      proposal: {
        id: proposal.id,
        version: proposal.version,
        models: [...proposedSensorModels(proposal.items).keys()],
      },
      points,
      zones,
      canEdit,
      job,
      devices: canEdit ? devices.map(({ id, sn, model }) => ({ id, sn, model })) : [],
    };
  },
});

async function lockPlan(ctx: CommandContext, siteId: string, proposalId: string) {
  if (ctx.actor.via !== undefined) throw new Forbidden('installation workbench is for staff');
  const site = await lockActiveSite(ctx.tx, siteId);
  if (!site) throw new NotFound('site', siteId);
  const proposal = await activeProposal(ctx.tx, siteId, true);
  if (proposal?.id !== proposalId) throw new Conflict('The proposal has changed');
  return { site, proposal, points: await activePoints(ctx.tx, proposalId) };
}
function requirePoint(points: PointRow[], id: string, revision: string) {
  const point = points.find((row) => row.id === id);
  if (!point) throw new NotFound('installation point', id);
  if (point.revision !== revision) throw new Conflict('The installation point has changed');
  return point;
}
function pointAudit(point: PointRow, before: unknown, after: unknown) {
  return { objectType: 'installation_point', objectId: point.id, clientId: point.clientId, before, after };
}

export const saveInstallationPoint = defineCommand({
  name: 'lifecycle.installationPoint.save',
  permission: lifecyclePermissions.saveInstallationPoint,
  input: InstallationPointInput,
  describe: (input) => `Save installation point ${String(input.pointNo)} for site ${input.siteId}`,
  handle: async (ctx, { id, revision, siteId, proposalId, ...details }) => {
    const { site, proposal, points } = await lockPlan(ctx, siteId, proposalId);
    const before = id && revision ? requirePoint(points, id, revision) : null;
    const models = proposedSensorModels(proposal.items);
    const otherPoints = points.filter((point) => point.id !== id);
    if (otherPoints.some((point) => point.pointNo === details.pointNo))
      throw new Conflict('Point number is already used');
    if (
      (models.get(details.model) ?? 0) <= otherPoints.filter((point) => point.model === details.model).length
    )
      throw new RuleViolation('D-67', 'The selected sensor model or quantity is not in the active proposal');
    if (details.zoneId && details.zoneId !== before?.zoneId)
      if (!(await activeZonesOf(ctx.tx, siteId)).some((zone) => zone.id === details.zoneId))
        throw new NotFound('zone of this project', details.zoneId);
    const next = {
      ...details,
      id: id ?? ctx.newId(),
      revision: ctx.newId(),
      siteId,
      proposalId,
      clientId: site.clientId,
      createdAt: before?.createdAt ?? ctx.now,
      createdBy: before?.createdBy ?? ctx.actor.id,
      archivedAt: null,
    };
    await savePoint(ctx.tx, next, before !== null);
    return { result: { id: next.id, revision: next.revision }, audit: pointAudit(next, before, next) };
  },
});

export const archiveInstallationPoint = defineCommand({
  name: 'lifecycle.installationPoint.archive',
  permission: lifecyclePermissions.archiveInstallationPoint,
  input: InstallationPointRevision,
  describe: ({ id }) => `Archive installation point ${id}`,
  handle: async (ctx, { id, siteId, proposalId, revision }) => {
    const { points } = await lockPlan(ctx, siteId, proposalId);
    const before = requirePoint(points, id, revision);
    const next = { ...before, revision: ctx.newId(), archivedAt: ctx.now };
    await savePoint(ctx.tx, next, true);
    return { result: { id }, audit: pointAudit(next, before, next) };
  },
});

/** D-81: the device a label names; new at this store unless the client has it on its list already. */
async function deviceOfCode(ctx: CommandContext, code: string, point: PointRow): Promise<string> {
  const read = (await readCodes(ctx.tx, [code]))[0];
  if (!read?.sn)
    throw new ValidationFailed([
      { path: 'code', message: 'the serial number of this device ID is not known yet' },
    ]);
  const { siteId, clientId } = point;
  // The factory list may not know the camera yet: then it is the planned model until the list or the platform says otherwise.
  const model = read.model ?? point.model;
  return deviceForInstallation(ctx, { siteId, clientId, sn: read.sn, model, mac: read.mac });
}

/** D-67: puts a device at a point, by its id or by the code on its label. The caller has locked the plan. */
export async function installDevice(
  ctx: CommandContext,
  points: PointRow[],
  point: PointRow,
  device: { deviceId: string | null; code: string | null; note: string | null },
) {
  const { siteId, clientId } = point;
  const deviceId = device.deviceId ?? (await deviceOfCode(ctx, device.code ?? '', point));
  const selected = await lockDevice(ctx.tx, clientId, deviceId);
  if (!selected) throw new NotFound('device', deviceId);
  if (selected.model !== point.model)
    throw new RuleViolation('D-67', 'The device model does not match the point model');
  const latest = await latestDeviceMovement(ctx.tx, selected.sn);
  const installedElsewhere =
    selected.siteId !== siteId &&
    (selected.syncedAt !== null || ['installed', 'online', 'calibrated'].includes(selected.status));
  const alreadyLinked =
    (latest?.purpose === 'installation' || latest?.purpose === 'replacement_in') &&
    (latest.siteId !== siteId || points.some(({ id }) => id === latest.pointId));
  if (installedElsewhere || alreadyLinked)
    throw new RuleViolation('D-67', 'The device is already installed at an active point or another store');
  const { note } = device;
  const row = await recordPointInstallation(ctx, {
    sn: selected.sn,
    siteId,
    clientId,
    pointId: point.id,
    note,
  });
  await savePoint(ctx.tx, { ...point, revision: ctx.newId() }, true);
  return { ...row, pointNo: point.pointNo, deviceId };
}

export const installAtPoint = defineCommand({
  name: 'lifecycle.installationPoint.install',
  permission: lifecyclePermissions.installAtPoint,
  input: InstallAtPointInput,
  describe: ({ id, deviceId, code }) => `Link device ${deviceId ?? code ?? ''} to installation point ${id}`,
  handle: async (ctx, { id, siteId, proposalId, revision, ...device }) => {
    const { points } = await lockPlan(ctx, siteId, proposalId);
    const point = requirePoint(points, id, revision);
    return {
      result: { id },
      audit: pointAudit(point, null, await installDevice(ctx, points, point, device)),
    };
  },
});

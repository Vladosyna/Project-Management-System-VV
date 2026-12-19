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
  NotFound,
  RuleViolation,
  type CommandContext,
} from '../kernel/index.ts';
import { proposedSensorModels } from '../quotations/index.ts';
import { insertMovement } from '../shipments/index.ts';
import { lifecyclePermissions } from './permissions.ts';
import { findActiveSite, lockActiveSite } from './repository.ts';
import { installationPointView } from './installation/point-view.ts';
import {
  activeProposal,
  allPoints,
  clientDevices,
  installationJob,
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
    const canEdit =
      ctx.actor.via === undefined && ctx.actor.roles.some((role) => role === 'director' || role === 'pm');
    if (!proposal) return { proposal: null, points: [], devices: [], canEdit, job };
    const rows = await allPoints(ctx.tx, siteId);
    const movements = await pointMovements(
      ctx.tx,
      rows.map(({ point }) => point.id),
    );
    const devices = await clientDevices(ctx.tx, site.clientId);
    const points = installationPointView({
      rows,
      movements,
      devices,
      proposalId: proposal.id,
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
  const rows = await allPoints(ctx.tx, siteId);
  return {
    site,
    proposal,
    points: rows
      .filter(({ point }) => point.proposalId === proposalId && !point.archivedAt)
      .map(({ point }) => point),
  };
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

export const installAtPoint = defineCommand({
  name: 'devices.device.installAtPoint',
  permission: lifecyclePermissions.installAtPoint,
  input: InstallAtPointInput,
  describe: ({ id, deviceId }) => `Link device ${deviceId} to installation point ${id}`,
  handle: async (ctx, { id, siteId, proposalId, revision, deviceId, note }) => {
    const { site, points } = await lockPlan(ctx, siteId, proposalId);
    const point = requirePoint(points, id, revision);
    const selected = await lockDevice(ctx.tx, site.clientId, deviceId);
    if (!selected) throw new NotFound('device', deviceId);
    const row = {
      id: ctx.newId(),
      sn: selected.sn,
      purpose: 'installation' as const,
      clientId: site.clientId,
      siteId,
      pointId: id,
      note,
      recordedBy: ctx.actor.id,
      recordedVia: 'web' as const,
      recordedAt: ctx.now,
    };
    await insertMovement(ctx.tx, row);
    await savePoint(ctx.tx, { ...point, revision: ctx.newId() }, true);
    ctx.emit('shipments.device.moved', { sn: selected.sn, purpose: row.purpose, siteId }, site.clientId);
    return { result: { id }, audit: pointAudit(point, null, { ...row, pointNo: point.pointNo, deviceId }) };
  },
});

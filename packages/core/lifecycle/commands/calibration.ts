// lifecycle.calibration.request / openAccess / complete / withdraw — a store's calibration (R3, R10, R11; D-34 C2): asked
// for with the message it was asked in, the hours the client opens access, the result. Without an approved DPIA access is
// not recorded and nothing is calibrated; the request itself is kept, and R10 tells the PM. Never a password (rule 6).
// D-98: hours of access are needed only where the client approves; a large site (L) is calibrated part by part.
import { z } from 'zod';
import { commercialCoverage } from '../../commercial/index.ts';
import { Conflict, defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import {
  calibrationSite,
  insertCalibration,
  runningCalibration,
  updateCalibration,
  type Tx,
} from '../repository.ts';
import { needsApproval } from '../rules/calibration.ts';
import { calibrationRule } from '../rules/calibration.config.ts';

const text = z.string().trim().min(3).max(1000);
/** D-98: the shop or area of a large site; left out for a store. */
const part = z.string().trim().min(1).max(120).optional();
const audit = (row: { id: string; clientId: string }, before: object | null, after: object) => ({
  objectType: 'calibration',
  objectId: row.id,
  clientId: row.clientId,
  before,
  after,
});
const running = async (tx: Tx, siteId: string, of?: string) => {
  const row = await runningCalibration(tx, siteId, of);
  if (!row) throw new NotFound('calibration', siteId);
  return row;
};
const activeSite = async (tx: Tx, siteId: string, of?: string) => {
  const store = await calibrationSite(tx, siteId);
  if (!store) throw new NotFound('site', siteId);
  if (of !== undefined && store.standard !== 'L')
    throw new ValidationFailed([{ path: 'part', message: 'only a large site (L) has parts' }]);
  return store;
};
const needsDpia = async (tx: Tx, siteId: string) => {
  if (!(await commercialCoverage(tx)).get(siteId)?.dpia)
    throw new RuleViolation(calibrationRule.cite, 'no calibration before the DPIA is approved in writing');
};

/** Where no client is asked, no message has to be named. */
const PLANNED = 'Planned in OCS';

export const requestCalibration = defineCommand({
  name: 'lifecycle.calibration.request',
  permission: lifecyclePermissions.requestCalibration,
  input: z.object({ siteId: z.uuid(), part, requestedOn: z.iso.date(), requestRef: text.optional() }),
  describe: (i) => `Record the calibration request of site ${i.siteId}, ${i.requestedOn}`,
  handle: async (ctx, i) => {
    const store = await activeSite(ctx.tx, i.siteId, i.part);
    if (i.requestRef === undefined && needsApproval(store))
      throw new ValidationFailed([{ path: 'requestRef', message: 'the message the client was asked in' }]);
    if (i.requestedOn > ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'requestedOn', message: 'not in the future' }]);
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      requestedOn: i.requestedOn,
      requestRef: i.requestRef ?? PLANNED,
      part: i.part ?? null,
      requestedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    if (!(await insertCalibration(ctx.tx, row)))
      throw new Conflict('this store or part already has a calibration under way');
    ctx.emit('lifecycle.calibration.requested', { siteId: store.id }, store.clientId);
    return { result: { id: row.id }, audit: audit(row, null, row) };
  },
});

export const openCalibrationAccess = defineCommand({
  name: 'lifecycle.calibration.openAccess',
  permission: lifecyclePermissions.openCalibrationAccess,
  input: z.object({
    siteId: z.uuid(),
    from: z.iso.datetime({ offset: true }),
    hours: z.number().int().min(1).max(720).default(calibrationRule.accessHours),
  }),
  describe: (i) => `Record that access for the calibration of site ${i.siteId} opens at ${i.from}`,
  handle: async (ctx, i) => {
    const row = await running(ctx.tx, i.siteId);
    await needsDpia(ctx.tx, i.siteId);
    const accessFrom = new Date(i.from);
    const set = { accessFrom, accessUntil: new Date(accessFrom.getTime() + i.hours * 3_600_000) };
    // Other hours start a row of their own, so that the warning for the earlier hours ends and a new one can come (R11).
    const again = row.accessFrom !== null;
    const next = again ? { ...row, ...set, id: ctx.newId(), createdAt: ctx.now } : row;
    if (again) {
      await updateCalibration(ctx.tx, row.id, { archivedAt: ctx.now });
      await insertCalibration(ctx.tx, next);
    } else await updateCalibration(ctx.tx, row.id, set);
    ctx.emit('lifecycle.calibration.accessOpened', { siteId: row.siteId }, row.clientId);
    return {
      result: { id: next.id, accessUntil: set.accessUntil.toISOString() },
      audit: audit(next, row, { ...set, replaces: again ? row.id : null }),
    };
  },
});

export const completeCalibration = defineCommand({
  name: 'lifecycle.calibration.complete',
  permission: lifecyclePermissions.completeCalibration,
  input: z.object({
    siteId: z.uuid(),
    part,
    doneOn: z.iso.date(),
    result: text,
    /** With a part: whether other parts still have to follow. The site counts as calibrated once none do. */
    moreToCome: z.boolean().optional(),
  }),
  describe: (i) =>
    `Record that ${i.part ? `${i.part} of ` : ''}site ${i.siteId} was calibrated on ${i.doneOn}`,
  handle: async (ctx, i) => {
    const store = await activeSite(ctx.tx, i.siteId, i.part);
    if (i.moreToCome && i.part === undefined)
      throw new ValidationFailed([{ path: 'moreToCome', message: 'only with a part' }]);
    const approval = needsApproval(store);
    const known = await runningCalibration(ctx.tx, store.id, i.part);
    if (!known && approval) throw new NotFound('calibration', store.id);
    await needsDpia(ctx.tx, store.id);
    if (approval && !known?.accessFrom)
      throw new RuleViolation(calibrationRule.cite, 'record the access first');
    if (known?.accessFrom && known.accessFrom > ctx.now)
      throw new RuleViolation(calibrationRule.cite, 'the access of the client has not opened yet');
    if ((known && i.doneOn < known.requestedOn) || i.doneOn > ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'doneOn', message: 'between the request and today' }]);
    const set = {
      doneOn: i.doneOn,
      result: i.result,
      doneBy: ctx.actor.id,
      moreToCome: i.part !== undefined && (i.moreToCome ?? true),
    };
    // Nobody has to be asked: the calibration may be recorded in one step.
    const row = known ?? {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      requestedOn: i.doneOn,
      requestRef: PLANNED,
      requestedBy: ctx.actor.id,
      createdAt: ctx.now,
      part: i.part ?? null,
    };
    if (known) await updateCalibration(ctx.tx, row.id, set);
    else await insertCalibration(ctx.tx, { ...row, ...set });
    ctx.emit('lifecycle.calibration.completed', { siteId: row.siteId, doneOn: i.doneOn }, row.clientId);
    return { result: { id: row.id }, audit: audit(row, known ?? null, { ...row, ...set }) };
  },
});

export const withdrawCalibration = defineCommand({
  name: 'lifecycle.calibration.withdraw',
  permission: lifecyclePermissions.withdrawCalibration,
  input: z.object({ siteId: z.uuid(), part, reason: text }),
  describe: (i) => `Withdraw the calibration request of site ${i.siteId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await running(ctx.tx, i.siteId, i.part);
    await updateCalibration(ctx.tx, row.id, { archivedAt: ctx.now });
    ctx.emit('lifecycle.calibration.withdrawn', { siteId: row.siteId }, row.clientId);
    return { result: { id: row.id }, audit: audit(row, row, { archivedAt: ctx.now, reason: i.reason }) };
  },
});

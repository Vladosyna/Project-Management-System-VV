// devices.liveChange.plan / giveNotice / execute / confirm / withdraw — R22, Change-management SOP Part 1: a change to
// devices live at a client's stores. Planned with its owner, internal sign-off and way back; the client is told by a person
// outside OCS and the notice is recorded; only then is it made; its outcome is shown by a check or a log, never assumed.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  CHANGE_OUTCOMES,
  findActiveSites,
  insertLiveChanges,
  isActiveStaff,
  LIVE_CHANGE_KINDS,
  lockLiveChanges,
  NOTICE_KINDS,
  updateLiveChanges,
  type LiveChange,
  type Tx,
} from '../repository.ts';
import { liveChangeRule as rule } from '../rules/live-change.config.ts';

const text = z.string().trim().min(3).max(2000);
const ids = z.array(z.uuid()).min(1).max(500);

/** The named changes, all still open; a change that is withdrawn or has its outcome is history. */
async function open(tx: Tx, wanted: readonly string[]): Promise<LiveChange[]> {
  const rows = await lockLiveChanges(tx, wanted);
  const missing = wanted.find((id) => !rows.some((r) => r.id === id));
  if (missing) throw new NotFound('live change', missing);
  if (rows.some((r) => r.outcome !== null))
    throw new ValidationFailed([{ path: 'changeIds', message: 'the outcome is already recorded' }]);
  return rows;
}
const auditOf = (rows: readonly LiveChange[], after: object) => ({
  objectType: 'live_change',
  objectId: rows[0]?.groupId ?? '',
  // Stores of several clients may change together: then the record belongs to none of them.
  clientId: rows.every((r) => r.clientId === rows[0]?.clientId) ? (rows[0]?.clientId ?? null) : null,
  before: rows,
  after,
});
const notAfterToday = (path: string, date: string, now: Date) => {
  if (date > now.toISOString().slice(0, 10))
    throw new ValidationFailed([{ path, message: 'not in the future' }]);
};

export const planLiveChange = defineCommand({
  name: 'devices.liveChange.plan',
  permission: devicesPermissions.planLiveChange,
  input: z.object({
    siteIds: ids,
    kind: z.enum(LIVE_CHANGE_KINDS),
    description: text,
    plannedOn: z.iso.date(),
    ownerId: z.uuid(),
    /** Step 2: where it was tested or reviewed. */
    signOffRef: text,
    /** Step 3: how to undo it, and how a failure shows. */
    rollbackPlan: text,
  }),
  describe: (i) => `Plan a change to live devices of ${String(i.siteIds.length)} stores, ${i.plannedOn}`,
  handle: async (ctx, i) => {
    const siteIds = [...new Set(i.siteIds)];
    const stores = await findActiveSites(ctx.tx, siteIds);
    const missing = siteIds.find((id) => !stores.some((s) => s.id === id));
    if (missing) throw new NotFound('site', missing);
    if (!(await isActiveStaff(ctx.tx, i.ownerId))) throw new NotFound('user', i.ownerId);
    const groupId = ctx.newId();
    const rows = stores.map((s) => ({
      id: ctx.newId(),
      groupId,
      clientId: s.clientId,
      siteId: s.id,
      kind: i.kind,
      description: i.description,
      plannedOn: i.plannedOn,
      ownerId: i.ownerId,
      signOffRef: i.signOffRef,
      rollbackPlan: i.rollbackPlan,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    }));
    await insertLiveChanges(ctx.tx, rows);
    for (const r of rows) ctx.emit('devices.liveChange.planned', { siteId: r.siteId, groupId }, r.clientId);
    const clients = new Set(rows.map((r) => r.clientId));
    return {
      result: { groupId, changeIds: rows.map((r) => r.id) },
      audit: {
        objectType: 'live_change',
        objectId: groupId,
        clientId: clients.size === 1 ? (rows[0]?.clientId ?? null) : null,
        before: null,
        after: rows,
      },
    };
  },
});

export const giveChangeNotice = defineCommand({
  name: 'devices.liveChange.giveNotice',
  permission: devicesPermissions.giveChangeNotice,
  input: z.object({ changeIds: ids, kind: z.enum(NOTICE_KINDS), on: z.iso.date(), ref: text }),
  describe: (i) => `Record the client's ${i.kind} for ${String(i.changeIds.length)} changes, ${i.on}`,
  handle: async (ctx, i) => {
    const rows = await open(ctx.tx, i.changeIds);
    notAfterToday('on', i.on, ctx.now);
    if (rows.some((r) => r.executedOn !== null))
      throw new ValidationFailed([{ path: 'changeIds', message: 'the change is already made' }]);
    const set = { noticeKind: i.kind, noticeOn: i.on, noticeRef: i.ref };
    await updateLiveChanges(ctx.tx, i.changeIds, set);
    return { result: { updated: rows.length }, audit: auditOf(rows, set) };
  },
});

export const executeLiveChange = defineCommand({
  name: 'devices.liveChange.execute',
  permission: devicesPermissions.executeLiveChange,
  input: z.object({ changeIds: ids, executedOn: z.iso.date() }),
  describe: (i) => `Record ${String(i.changeIds.length)} changes as made on ${i.executedOn}`,
  handle: async (ctx, i) => {
    const rows = await open(ctx.tx, i.changeIds);
    notAfterToday('executedOn', i.executedOn, ctx.now);
    if (rows.some((r) => r.noticeOn === null || r.noticeOn > i.executedOn))
      throw new RuleViolation(rule.cite, rule.notice);
    await updateLiveChanges(ctx.tx, i.changeIds, { executedOn: i.executedOn });
    for (const r of rows)
      ctx.emit('devices.liveChange.executed', { siteId: r.siteId, groupId: r.groupId }, r.clientId);
    return { result: { updated: rows.length }, audit: auditOf(rows, { executedOn: i.executedOn }) };
  },
});

export const confirmLiveChange = defineCommand({
  name: 'devices.liveChange.confirm',
  permission: devicesPermissions.confirmLiveChange,
  input: z.object({ changeIds: ids, outcome: z.enum(CHANGE_OUTCOMES), ref: text }),
  describe: (i) => `Record the outcome of ${String(i.changeIds.length)} changes: ${i.outcome}`,
  handle: async (ctx, i) => {
    const rows = await open(ctx.tx, i.changeIds);
    if (rows.some((r) => r.executedOn === null)) throw new RuleViolation(rule.cite, rule.confirm);
    const set = { outcome: i.outcome, outcomeRef: i.ref };
    await updateLiveChanges(ctx.tx, i.changeIds, set);
    for (const r of rows)
      ctx.emit('devices.liveChange.confirmed', { siteId: r.siteId, outcome: i.outcome }, r.clientId);
    return { result: { updated: rows.length }, audit: auditOf(rows, set) };
  },
});

export const withdrawLiveChange = defineCommand({
  name: 'devices.liveChange.withdraw',
  permission: devicesPermissions.withdrawLiveChange,
  input: z.object({ changeIds: ids, reason: text }),
  describe: (i) => `Withdraw ${String(i.changeIds.length)} planned changes: ${i.reason}`,
  handle: async (ctx, i) => {
    const rows = await open(ctx.tx, i.changeIds);
    if (rows.some((r) => r.executedOn !== null))
      throw new ValidationFailed([{ path: 'changeIds', message: 'the change is already made' }]);
    await updateLiveChanges(ctx.tx, i.changeIds, { archivedAt: ctx.now });
    return {
      result: { withdrawn: rows.length },
      audit: auditOf(rows, { archivedAt: ctx.now, reason: i.reason }),
    };
  },
});

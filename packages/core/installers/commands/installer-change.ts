// installers.change.record / decide / archive — I2 (D-58): work an installer bills outside its approved quote (an extra
// day, a cancelled visit): what, how much, why, and then who pays. A director or the sponsor decides, in person; the quote
// and its approval (E12 AC4) stay as they are.
import { z } from 'zod';
import { CHANGE_KINDS, CHANGE_PAYERS } from '../repository.ts';
import { isAmount, isRate, toEur } from '../../commercial/index.ts';
import { Conflict, defineCommand, Forbidden, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import {
  activePartner,
  findActiveSite,
  insertChange,
  lockActiveChange,
  updateChange,
} from '../repository.ts';

const text = z.string().trim().min(3).max(1000);
const audit = (row: { id: string; clientId: string }, before: object | null, after: object) => ({
  objectType: 'installer_change',
  objectId: row.id,
  clientId: row.clientId,
  before,
  after,
});

export const recordChange = defineCommand({
  name: 'installers.change.record',
  permission: installersPermissions.recordChange,
  input: z.object({
    siteId: z.uuid(),
    partnerId: z.uuid(),
    kind: z.enum(CHANGE_KINDS),
    description: text,
    amount: z.string().refine((v) => isAmount(v) && Number(v) > 0, 'above 0, up to 12 digits and 2 decimals'),
    currency: z.string().regex(/^[A-Z]{3}$/),
    /** EUR per 1 unit of the currency; required unless EUR. */
    fxRate: z.string().refine(isRate, 'positive, up to 6 decimals').optional(),
    fxDate: z.iso.date(),
    /** What caused it: the store was not ready, the client moved the date… */
    reason: text,
    sourceRef: z.string().trim().min(1).max(500).optional(),
  }),
  describe: (i) => `Record a change of ${i.amount} ${i.currency} billed by installer ${i.partnerId}`,
  handle: async (ctx, i) => {
    const byAgent = ctx.actor.via !== undefined;
    if (byAgent && !i.sourceRef)
      throw new ValidationFailed([
        { path: 'sourceRef', message: 'required when an AI agent proposes (D-58)' },
      ]);
    if (i.currency !== 'EUR' && !i.fxRate)
      throw new ValidationFailed([{ path: 'fxRate', message: 'required unless EUR' }]);
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    if (!(await activePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const fxRate = i.currency === 'EUR' ? '1' : (i.fxRate ?? '1');
    const row = {
      ...i,
      id: ctx.newId(),
      clientId: store.clientId,
      fxRate,
      eurAmount: toEur(i.amount, fxRate),
      sourceRef: i.sourceRef ?? null,
      recordedBy: ctx.actor.id,
      recordedVia: byAgent ? ('ai' as const) : ('web' as const),
      createdAt: ctx.now,
    };
    await insertChange(ctx.tx, row);
    ctx.emit('installers.change.recorded', { changeId: row.id, siteId: store.id }, store.clientId);
    return { result: { id: row.id, eurAmount: row.eurAmount }, audit: audit(row, null, row) };
  },
});

export const decideChange = defineCommand({
  name: 'installers.change.decide',
  permission: installersPermissions.decideChange,
  input: z.object({
    changeId: z.uuid(),
    decision: z.enum(['approved', 'refused']),
    /** Who pays; needed to approve. */
    payer: z.enum(CHANGE_PAYERS).optional(),
    /** The message, OA number or call the decision comes from. */
    decisionRef: text,
  }),
  describe: (i) =>
    `${i.decision === 'approved' ? 'Approve' : 'Refuse'} installer change ${i.changeId}${i.payer ? `, paid by ${i.payer}` : ''}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('installers.change.decide (a person, not an AI agent)');
    if (i.decision === 'approved' && !i.payer)
      throw new ValidationFailed([{ path: 'payer', message: 'say who pays to approve a change' }]);
    const row = await lockActiveChange(ctx.tx, i.changeId);
    if (!row) throw new NotFound('installer_change', i.changeId);
    if (row.status !== 'open') throw new Conflict(`already ${row.status}`);
    const set = {
      status: i.decision,
      payer: i.decision === 'approved' ? (i.payer ?? null) : null,
      decisionRef: i.decisionRef,
      decidedBy: ctx.actor.id,
      decidedAt: ctx.now,
    };
    await updateChange(ctx.tx, row.id, set);
    ctx.emit('installers.change.decided', { changeId: row.id, decision: i.decision }, row.clientId);
    return { result: { id: row.id, status: i.decision }, audit: audit(row, row, set) };
  },
});

export const archiveChange = defineCommand({
  name: 'installers.change.archive',
  permission: installersPermissions.archiveChange,
  input: z.object({ changeId: z.uuid(), reason: text }),
  describe: (i) => `Take back installer change ${i.changeId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockActiveChange(ctx.tx, i.changeId);
    if (!row) throw new NotFound('installer_change', i.changeId);
    // A decided change is the record of who pays: it stays.
    if (row.status !== 'open') throw new Conflict(`already ${row.status}`);
    await updateChange(ctx.tx, row.id, { archivedAt: ctx.now });
    ctx.emit('installers.change.archived', { changeId: row.id }, row.clientId);
    return { result: { id: row.id }, audit: audit(row, row, { archivedAt: ctx.now, reason: i.reason }) };
  },
});

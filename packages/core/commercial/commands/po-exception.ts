// commercial.poException.request / approve / withdraw — I3 (D-58; SOP-DEL-01 §8 C2): work goes on under the client's
// letter of commitment until the PO is due. A PM asks with the letter and the date; only the sponsor approves, in person.
// One per store; a withdrawn one is archived with its reason, never deleted.
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  Forbidden,
  NotFound,
  RuleViolation,
  ValidationFailed,
} from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { activePoException, findActiveSite, insertPoException, updatePoException } from '../repository.ts';
import { poExceptionRule } from '../rules/po-exception.config.ts';

const audit = (row: { id: string; clientId: string }, before: object | null, after: object) => ({
  objectType: 'po_exception',
  objectId: row.id,
  clientId: row.clientId,
  before,
  after,
});

export const requestPoException = defineCommand({
  name: 'commercial.poException.request',
  permission: commercialPermissions.requestPoException,
  input: z.object({
    siteId: z.uuid(),
    /** Where the letter is: file, message or folder link. No amounts. */
    letterRef: z.string().trim().min(3).max(500),
    poDue: z.iso.date(),
  }),
  describe: (i) => `Ask the sponsor to accept a letter of commitment until ${i.poDue}`,
  handle: async (ctx, i) => {
    const store = await findActiveSite(ctx.tx, i.siteId);
    if (!store) throw new NotFound('site', i.siteId);
    if (i.poDue < ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'poDue', message: 'not in the past' }]);
    if (await activePoException(ctx.tx, store.id))
      throw new Conflict('this store already has a letter of commitment; withdraw it first');
    const row = {
      id: ctx.newId(),
      clientId: store.clientId,
      siteId: store.id,
      letterRef: i.letterRef,
      poDue: i.poDue,
      requestedBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    await insertPoException(ctx.tx, row);
    ctx.emit('commercial.poException.requested', { siteId: store.id, poDue: i.poDue }, store.clientId);
    return { result: { id: row.id }, audit: audit(row, null, row) };
  },
});

export const approvePoException = defineCommand({
  name: 'commercial.poException.approve',
  permission: commercialPermissions.approvePoException,
  input: z.object({ siteId: z.uuid() }),
  describe: (i) => `Accept the letter of commitment of store ${i.siteId} until its PO is due`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('commercial.poException.approve (a person, not an AI agent)');
    const row = await activePoException(ctx.tx, i.siteId);
    if (!row) throw new NotFound('po_exception', i.siteId);
    if (row.approvedAt) throw new Conflict('already approved');
    if (row.poDue < ctx.now.toISOString().slice(0, 10))
      throw new RuleViolation(poExceptionRule.cite, 'the PO was due already; ask again with a new date');
    const set = { approvedBy: ctx.actor.id, approvedAt: ctx.now };
    await updatePoException(ctx.tx, row.id, set);
    ctx.emit('commercial.poException.approved', { siteId: row.siteId, poDue: row.poDue }, row.clientId);
    return { result: { id: row.id, poDue: row.poDue }, audit: audit(row, row, set) };
  },
});

export const withdrawPoException = defineCommand({
  name: 'commercial.poException.withdraw',
  permission: commercialPermissions.withdrawPoException,
  input: z.object({ siteId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Withdraw the letter of commitment of store ${i.siteId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await activePoException(ctx.tx, i.siteId);
    if (!row) throw new NotFound('po_exception', i.siteId);
    await updatePoException(ctx.tx, row.id, { archivedAt: ctx.now });
    ctx.emit('commercial.poException.withdrawn', { siteId: row.siteId }, row.clientId);
    return {
      result: { id: row.id },
      audit: audit(row, row, { archivedAt: ctx.now, reason: i.reason }),
    };
  },
});

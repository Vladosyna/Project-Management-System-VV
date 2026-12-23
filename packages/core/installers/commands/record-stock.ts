// installers.stock.record — D-59 (design/stock-check-and-store-plan.md §4.1): what an installer holds, as an append-only
// ledger per catalogue code. In transit → received (takes its in-transit count back) → used for a store. Nobody uses more
// than is on hand; a mistake or a count is an adjustment with its reason, never an edit.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { CATALOGUE_CODES } from '../../quotations/index.ts';
import { installersPermissions } from '../permissions.ts';
import {
  activePartner,
  findActiveSite,
  insertStockEntries,
  lockStock,
  STOCK_ENTRY_KINDS,
} from '../repository.ts';
import { onHand } from '../rules/stock-balance.ts';

export const recordStock = defineCommand({
  name: 'installers.stock.record',
  permission: installersPermissions.recordStock,
  input: z.object({
    partnerId: z.uuid(),
    itemCode: z.enum(CATALOGUE_CODES),
    kind: z.enum(STOCK_ENTRY_KINDS),
    /** How many; only an adjustment may be negative. */
    quantity: z
      .number()
      .int()
      .min(-10_000)
      .max(10_000)
      .refine((n) => n !== 0, 'not 0'),
    siteId: z.uuid().optional(),
    reason: z.string().trim().min(3).max(500).optional(),
  }),
  describe: (i) => `Installer stock: ${i.kind} ${String(i.quantity)} × ${i.itemCode}`,
  handle: async (ctx, i) => {
    if (i.kind !== 'adjusted' && i.quantity < 0)
      throw new ValidationFailed([{ path: 'quantity', message: 'only an adjustment may be negative' }]);
    if (i.kind === 'adjusted' && !i.reason)
      throw new ValidationFailed([{ path: 'reason', message: 'required for an adjustment' }]);
    if (i.kind === 'used' && !i.siteId)
      throw new ValidationFailed([{ path: 'siteId', message: 'the store it was used for' }]);
    if (!(await activePartner(ctx.tx, i.partnerId))) throw new NotFound('partner', i.partnerId);
    const store = i.siteId ? await findActiveSite(ctx.tx, i.siteId) : undefined;
    if (i.siteId && !store) throw new NotFound('site', i.siteId);
    const now = onHand(await lockStock(ctx.tx, i.partnerId, i.itemCode));
    const change = i.kind === 'used' ? -i.quantity : i.quantity;
    if (i.kind !== 'in_transit' && now.onHand + change < 0)
      throw new RuleViolation(
        'D-59',
        `only ${String(now.onHand)} × ${i.itemCode} on hand; adjust the count first`,
      );
    const row = (kind: typeof i.kind, quantity: number) => ({
      id: ctx.newId(),
      partnerId: i.partnerId,
      itemCode: i.itemCode,
      kind,
      quantity,
      siteId: store?.id ?? null,
      reason: i.reason ?? null,
      recordedBy: ctx.actor.id,
      recordedAt: ctx.now,
    });
    const arrived = i.kind === 'received' ? Math.min(i.quantity, Math.max(now.inTransit, 0)) : 0;
    const entry = row(i.kind, change);
    await insertStockEntries(ctx.tx, [entry, ...(arrived > 0 ? [row('in_transit', -arrived)] : [])]);
    const after = {
      onHand: i.kind === 'in_transit' ? now.onHand : now.onHand + change,
      inTransit: i.kind === 'in_transit' ? now.inTransit + change : now.inTransit - arrived,
    };
    const clientId = store?.clientId ?? null;
    ctx.emit('installers.stock.recorded', { partnerId: i.partnerId, itemCode: i.itemCode }, clientId);
    return {
      result: { id: entry.id, ...after },
      audit: {
        objectType: 'partner_stock_entry',
        objectId: entry.id,
        clientId,
        before: now,
        after: { ...entry, ...after },
      },
    };
  },
});

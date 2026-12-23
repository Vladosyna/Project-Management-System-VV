// commercial.record.linkSites — P3 (D-44 (3), D-45 (1)): link further stores to a client PO or client invoice that
// covers a batch: active stores of the same client and the same country as the store the record was entered on, not
// that store itself, not linked already. A person links; an AI agent proposes it and a person accepts (D-58; Vlad,
// 23 Dec). A linked store counts the record for R5, R13 and R14 (commercial.gaps.read).
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  Forbidden,
  NotFound,
  RuleViolation,
  type CommandContext,
} from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { activeLinksOf, insertLinks, lockActiveRecord, storesOf } from '../repository.ts';
import { batchRecordsRule } from '../rules/batch-records.config.ts';

type Tx = CommandContext['tx'];
interface Link {
  readonly recordId: string;
  readonly siteIds: readonly string[];
}

/** The record and the stores to add, or the reason they cannot be linked. */
async function checkLink(tx: Tx, i: Link) {
  const record = await lockActiveRecord(tx, i.recordId);
  if (!record) throw new NotFound('commercial_record', i.recordId);
  if (!(batchRecordsRule.kinds as readonly string[]).includes(record.kind))
    throw new RuleViolation(
      batchRecordsRule.cite,
      'only a client quotation, PO or invoice covers a batch of stores',
    );
  const wanted = [...new Set(i.siteIds)];
  const stores = await storesOf(tx, [record.siteId, ...wanted]);
  const home = stores.find((s) => s.id === record.siteId);
  if (!home) throw new NotFound('site', record.siteId);
  const linked = new Set((await activeLinksOf(tx, record.id)).map((l) => l.siteId));
  for (const id of wanted) {
    const s = stores.find((x) => x.id === id);
    if (!s) throw new NotFound('site', id);
    if (id === record.siteId)
      throw new RuleViolation(batchRecordsRule.cite, 'the record is entered on this store');
    if (s.clientId !== record.clientId || s.countryCode !== home.countryCode)
      throw new RuleViolation(batchRecordsRule.cite, 'a batch covers stores of one client in one country');
    if (linked.has(id)) throw new Conflict(`store ${id} is already linked`);
  }
  return { record, wanted, linked };
}

/**
 * D-69 (4), for a proposal: true = every store is on the record already. A link nobody could accept is refused now, so a
 * person never sees it; `siteId` is the store the proposal stands on: the one the record is entered on.
 */
export async function recordCovers(tx: Tx, i: Link, siteId: string): Promise<boolean> {
  const linked = new Set((await activeLinksOf(tx, i.recordId)).map((l) => l.siteId));
  if (i.siteIds.every((id) => linked.has(id))) return true;
  const { record } = await checkLink(tx, i);
  if (record.siteId !== siteId)
    throw new RuleViolation(batchRecordsRule.cite, 'propose it on the store the record is entered on');
  return false;
}

export const linkSites = defineCommand({
  name: 'commercial.record.linkSites',
  permission: commercialPermissions.linkSites,
  input: z.object({ recordId: z.uuid(), siteIds: z.array(z.uuid()).min(1).max(200) }),
  describe: (i) => `Link ${String(i.siteIds.length)} store(s) to commercial record ${i.recordId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'commercial.record.linkSites (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const { record, wanted, linked } = await checkLink(ctx.tx, i);
    const rows = wanted.map((siteId) => ({
      recordId: record.id,
      clientId: record.clientId,
      siteId,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    }));
    await insertLinks(ctx.tx, rows);
    ctx.emit('commercial.record.sitesLinked', { recordId: record.id, siteIds: wanted }, record.clientId);
    return {
      result: { linked: rows.length },
      audit: {
        objectType: 'commercial_record',
        objectId: record.id,
        clientId: record.clientId,
        before: { linkedSites: [...linked] },
        after: { linkedSites: [...linked, ...wanted] },
      },
    };
  },
});

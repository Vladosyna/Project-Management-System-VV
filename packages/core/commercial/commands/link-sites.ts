// commercial.record.linkSites — P3 (D-44 (3), D-45 (1)): link further stores to a client PO or client invoice that
// covers a batch: active stores of the same client and the same country as the store the record was entered on, not
// that store itself, not linked already. A person only (a link has no proposal step). A linked store counts the record
// for R5, R13 and R14 (commercial.gaps.read).
import { z } from 'zod';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { activeLinksOf, insertLinks, lockActiveRecord, storesOf } from '../repository.ts';
import { batchRecordsRule } from '../rules/batch-records.config.ts';

export const linkSites = defineCommand({
  name: 'commercial.record.linkSites',
  permission: commercialPermissions.linkSites,
  input: z.object({ recordId: z.uuid(), siteIds: z.array(z.uuid()).min(1).max(200) }),
  describe: (i) => `Link ${String(i.siteIds.length)} store(s) to commercial record ${i.recordId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('commercial.record.linkSites (a person, not an AI agent)');
    const record = await lockActiveRecord(ctx.tx, i.recordId);
    if (!record) throw new NotFound('commercial_record', i.recordId);
    if (!(batchRecordsRule.kinds as readonly string[]).includes(record.kind))
      throw new RuleViolation(
        batchRecordsRule.cite,
        'only a client quotation, PO or invoice covers a batch of stores',
      );
    const wanted = [...new Set(i.siteIds)];
    const stores = await storesOf(ctx.tx, [record.siteId, ...wanted]);
    const home = stores.find((s) => s.id === record.siteId);
    if (!home) throw new NotFound('site', record.siteId);
    const linked = new Set((await activeLinksOf(ctx.tx, record.id)).map((l) => l.siteId));
    for (const id of wanted) {
      const s = stores.find((x) => x.id === id);
      if (!s) throw new NotFound('site', id);
      if (id === record.siteId)
        throw new RuleViolation(batchRecordsRule.cite, 'the record is entered on this store');
      if (s.clientId !== record.clientId || s.countryCode !== home.countryCode)
        throw new RuleViolation(batchRecordsRule.cite, 'a batch covers stores of one client in one country');
      if (linked.has(id)) throw new Conflict(`store ${id} is already linked`);
    }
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

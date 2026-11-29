// commercial.countryCompliance.read — P4 (D-45 (3)): a client's DPIA and LPA per country — whether the client agrees
// them per store or per country (org compliance scope), and the active country records by country and kind: status,
// reference, date, and whether a person confirmed it or it is still an AI proposal. Staff only.
import { z } from 'zod';
import { defineQuery, NotFound } from '../../kernel/index.ts';
import { commercialPermissions } from '../permissions.ts';
import { countryRecordsOf } from '../repository.ts';

export const countryCompliance = defineQuery({
  name: 'commercial.countryCompliance.read',
  permission: commercialPermissions.countryCompliance,
  input: z.object({ clientId: z.uuid() }),
  handle: async (ctx, i) => {
    const { scope, records } = await countryRecordsOf(ctx.tx, i.clientId);
    if (scope === null) throw new NotFound('client', i.clientId);
    return {
      scope,
      records: records.map((r) => ({
        id: r.id,
        countryCode: r.countryCode,
        kind: r.kind,
        status: r.status,
        reference: r.reference,
        recordDate: r.recordDate,
        confirmed: r.confirmedAt !== null,
        proposedVia: r.proposedVia,
      })),
    };
  },
});

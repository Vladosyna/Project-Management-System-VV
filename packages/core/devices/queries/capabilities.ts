// devices.capabilities.read — the capability matrix (D-34 C9): every answer in force, with its evidence, owner and the
// answers it replaced. "Not recorded" is not "not possible": what is missing has not been answered.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { everyCapability } from '../repository.ts';

type Row = Awaited<ReturnType<typeof everyCapability>>[number];
const question = (r: Omit<Row, 'archivedAt'>) =>
  [r.feature, r.model, r.firmware ?? '', r.algorithmVersion ?? '', r.countryCode ?? '']
    .join('\u0000')
    .toLowerCase();

export const capabilities = defineQuery({
  name: 'devices.capabilities.read',
  permission: devicesPermissions.capabilities,
  input: z.object({ feature: z.string().trim().min(1).max(200).optional() }),
  handle: async (ctx, i) => {
    const rows = await everyCapability(ctx.tx);
    const wanted = i.feature?.toLowerCase();
    return rows
      .filter((r) => r.archivedAt === null && (!wanted || r.feature.toLowerCase().includes(wanted)))
      .map((r) => ({
        ...r,
        earlier: rows
          .filter((e) => e.archivedAt !== null && question(e) === question(r))
          .map((e) => ({ status: e.status, answeredOn: e.answeredOn, evidence: e.evidence })),
      }));
  },
});

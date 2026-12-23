// installers.partnerFiles.read — PC AC4: the files the installer's company sent for one own job, and whether a person at
// Vionvision confirmed them. Never the files of staff or of the market (0083).
import { z } from 'zod';
import { visitFilesOfJob } from '../../files/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';

export const partnerFiles = defineQuery({
  name: 'installers.partnerFiles.read',
  permission: installersPermissions.partnerFiles,
  input: z.object({ jobId: z.uuid() }),
  handle: async (ctx, { jobId }) => ({
    files: (await visitFilesOfJob(ctx.tx, jobId)).map((f) => ({
      ...{ id: f.id, name: f.originalName, sentAt: f.createdAt.toISOString() },
      confirmed: f.confirmedAt !== null,
    })),
  }),
});

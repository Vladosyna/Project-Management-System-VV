// PC AC4 (D-46): the installer sends photos and papers of the visit of its own job, and takes one back until a person at
// Vionvision has confirmed it. The API reads the type from the file itself and scans it for viruses first.
import { z } from 'zod';
import { addVisitFile, archiveFile, outsideFilesSent, visitFilesOfJob } from '../../files/index.ts';
import { Conflict, defineCommand, Forbidden, NotFound, RuleViolation } from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import { ownJobPlace } from '../repository.ts';
import { visitFilePolicy } from '../rules/visit-files.config.ts';

export const sendVisitFile = defineCommand({
  name: 'installers.visitFile.send',
  permission: installersPermissions.sendVisitFile,
  input: z.object({
    jobId: z.uuid(),
    objectKey: z.string().trim().min(1).max(500),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    sizeBytes: z.number().int().positive().max(visitFilePolicy.maxBytes),
    mimeType: z.string().min(1).max(200),
    originalName: z.string().trim().min(1).max(255),
  }),
  describe: (i) => `Installer sends a file for job ${i.jobId}`,
  handle: async (ctx, { jobId, ...file }) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('the installer sends the files in person');
    const place = await ownJobPlace(ctx.tx, jobId);
    if (!place) throw new NotFound('installer_job', jobId);
    const files = await visitFilesOfJob(ctx.tx, jobId);
    const sent = await outsideFilesSent(ctx.tx, jobId);
    if (files.length >= visitFilePolicy.perJob || sent >= visitFilePolicy.sentPerJob)
      throw new RuleViolation(visitFilePolicy.cite, 'too many files for this job; send them as one zip');
    if (files.some((f) => f.sha256 === file.sha256)) throw new Conflict('this file is already here');
    const { sopFolder } = visitFilePolicy;
    const row = await addVisitFile(ctx, { ...file, ...place, jobId, sopFolder });
    return {
      result: { id: row.id },
      audit: {
        ...{ objectType: 'stored_file', objectId: row.id, clientId: row.clientId },
        ...{ before: null, after: row },
      },
    };
  },
});

export const takeBackVisitFile = defineCommand({
  name: 'installers.visitFile.takeBack',
  permission: installersPermissions.takeBackVisitFile,
  input: z.object({ jobId: z.uuid(), fileId: z.uuid() }),
  describe: (i) => `Installer takes back file ${i.fileId}`,
  handle: async (ctx, { jobId, fileId }) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('the installer takes a file back in person');
    const file = (await visitFilesOfJob(ctx.tx, jobId)).find((f) => f.id === fileId);
    if (!file) throw new NotFound('stored_file', fileId);
    if (file.confirmedAt) throw new Conflict('this file is confirmed already');
    await archiveFile(ctx, fileId);
    return {
      result: { id: fileId },
      audit: {
        ...{ objectType: 'stored_file', objectId: fileId, clientId: file.clientId },
        ...{ before: { archivedAt: null }, after: { archivedAt: ctx.now } },
      },
    };
  },
});

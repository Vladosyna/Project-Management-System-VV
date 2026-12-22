// files.siteFiles.read — D-46: the files of one project for its Files tab — name, SOP-DEL-02 folder, version, whether
// a person confirmed it, whether it is in DingTalk (with the link that opens it) and the upload state. Staff only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { filesOfSite } from '../repository.ts';

export const siteFiles = defineQuery({
  name: 'files.siteFiles.read',
  permission: filesPermissions.siteFiles,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) =>
    (await filesOfSite(ctx.tx, i.siteId)).map(({ file: f, upload: u }) => ({
      id: f.id,
      name: f.originalName,
      ownerType: f.ownerType,
      /** The record it belongs to, e.g. the PO; null: only the kind was given. */
      ownerId: f.ownerId,
      sopFolder: f.sopFolder,
      version: f.version,
      sizeBytes: f.sizeBytes,
      uploadedVia: f.uploadedVia,
      createdOn: f.createdAt.toISOString().slice(0, 10),
      confirmed: f.confirmedAt !== null,
      /** A copy is kept in OCS and opens there. */
      stored: f.objectKey !== null,
      dingtalkUrl: f.dingtalkUrl,
      /** none: not asked; pending; uploaded; failed (after 5 attempts, the PM is alerted). */
      upload: u ? u.status : f.dingtalkUrl ? ('uploaded' as const) : ('none' as const),
    })),
});

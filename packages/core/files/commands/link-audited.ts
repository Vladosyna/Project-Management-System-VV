// files.audited.link — D-46: after a PM reviewed the dry-run audit of the existing DingTalk project folders, the
// matched files are linked to their projects. Each becomes a stored file known only by its DingTalk link (no EU copy:
// originals stay in DingTalk, D-09), confirmed by the person who links it. A file already known (same dentry) is
// skipped, so the audit can be run and linked again. Never by an AI agent.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { filesPermissions } from '../permissions.ts';
import { activeSitesOf, insertFile, knownDentries } from '../repository.ts';

export const linkAudited = defineCommand({
  name: 'files.audited.link',
  permission: filesPermissions.linkAudited,
  input: z.object({
    files: z
      .array(
        z.object({
          siteId: z.uuid(),
          dentryId: z.string().min(1).max(200),
          spaceId: z.string().min(1).max(200).optional(),
          url: z.url().startsWith('https://').optional(),
          name: z.string().trim().min(1).max(255),
          /** As DingTalk reports it. */
          sizeBytes: z.number().int().positive(),
          /** SOP-DEL-02 folder or slot read by the audit. */
          slot: z.string().regex(/^(0[0-9]|1[01])$/),
        }),
      )
      .min(1)
      .max(500),
  }),
  describe: (i) => `Link ${String(i.files.length)} audited DingTalk files to their projects`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('files.audited.link (a person, not an AI agent)');
    const sites = new Map(
      (await activeSitesOf(ctx.tx, [...new Set(i.files.map((f) => f.siteId))])).map((s) => [s.id, s]),
    );
    const missing = i.files.find((f) => !sites.has(f.siteId));
    if (missing) throw new NotFound('site', missing.siteId);
    const known = await knownDentries(
      ctx.tx,
      i.files.map((f) => f.dentryId),
    );
    const linked: string[] = [];
    const seen = new Set<string>();
    for (const f of i.files) {
      if (known.has(f.dentryId) || seen.has(f.dentryId)) continue;
      seen.add(f.dentryId);
      const place = sites.get(f.siteId);
      if (!place) continue;
      const id = ctx.newId();
      await insertFile(ctx.tx, {
        id,
        clientId: place.clientId,
        siteId: place.id,
        ownerType: 'other',
        sopFolder: f.slot,
        objectKey: null,
        sha256: null,
        sizeBytes: f.sizeBytes,
        mimeType: 'application/octet-stream',
        originalName: f.name,
        uploadedBy: ctx.actor.id,
        uploadedVia: 'dingtalk_audit',
        dingtalkSpaceId: f.spaceId ?? null,
        dingtalkDentryId: f.dentryId,
        dingtalkUrl: f.url ?? null,
        confirmedBy: ctx.actor.id,
        confirmedAt: ctx.now,
        createdAt: ctx.now,
      });
      linked.push(id);
    }
    ctx.emit(
      'files.audited.linked',
      { linked: linked.length, skipped: i.files.length - linked.length },
      null,
    );
    return {
      result: { linked: linked.length, skipped: i.files.length - linked.length },
      audit: {
        objectType: 'stored_file',
        objectId: linked[0] ?? 'none',
        clientId: null,
        before: null,
        after: { linked, skipped: i.files.length - linked.length },
      },
    };
  },
});

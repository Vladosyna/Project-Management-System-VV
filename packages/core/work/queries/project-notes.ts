// work.projectNotes.read — D-57 (2): the notes block of a project, last updated first, each with its history (every
// save, newest first). RLS: a client sees only notes marked for it and no history (an earlier edit may have been
// internal); a partner sees none.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { notesOf, versionsOf } from '../repository.ts';

const iso = (d: Date) => d.toISOString();

export const projectNotes = defineQuery({
  name: 'work.projectNotes.read',
  permission: workPermissions.projectNotes,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, i) => {
    const notes = await notesOf(ctx.tx, i.siteId);
    const internal = ctx.actor.kind === 'staff' || ctx.actor.kind === 'system';
    const versions = internal
      ? await versionsOf(
          ctx.tx,
          notes.map((n) => n.id),
        )
      : [];
    return notes.map((n) => ({
      id: n.id,
      body: n.body,
      visibility: n.visibility,
      updatedAt: iso(n.updatedAt),
      updatedBy: internal ? n.updatedBy : null,
      history: versions
        .filter((v) => v.noteId === n.id)
        .map((v) => ({ body: v.body, visibility: v.visibility, at: iso(v.editedAt), by: v.editedBy })),
    }));
  },
});

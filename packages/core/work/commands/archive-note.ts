// work.note.archive — D-57 (2): take a project note out of the notes block. Never deleted: its history stays in the
// feed for staff (SOP-DEL-02 "never delete"). A person only.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { lockActiveNote, updateNote } from '../repository.ts';

export const archiveNote = defineCommand({
  name: 'work.note.archive',
  permission: workPermissions.archiveNote,
  input: z.object({ noteId: z.uuid() }),
  describe: (i) => `Archive note ${i.noteId}`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined) throw new Forbidden('work.note.archive (a person, not an AI agent)');
    const note = await lockActiveNote(ctx.tx, i.noteId);
    if (!note) throw new NotFound('project_note', i.noteId);
    await updateNote(ctx.tx, note.id, { archivedAt: ctx.now });
    ctx.emit('work.note.archived', { noteId: note.id, siteId: note.siteId }, note.clientId);
    return {
      result: { id: note.id },
      audit: {
        objectType: 'project_note',
        objectId: note.id,
        clientId: note.clientId,
        before: { archivedAt: null },
        after: { archivedAt: ctx.now.toISOString() },
      },
    };
  },
});

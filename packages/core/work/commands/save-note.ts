// work.note.save — D-57 (2), Vlad 1 Dec: add or edit a project note, the current information at hand on a project.
// Every save is kept (project_note_version) and shows in the feed in time order. Internal unless a person marks it
// for the client (D-57 (3)). A person only: an AI agent does not write notes.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { findActiveSite, insertNote, insertNoteVersion, lockActiveNote, updateNote } from '../repository.ts';

export const saveNote = defineCommand({
  name: 'work.note.save',
  permission: workPermissions.saveNote,
  input: z.object({
    siteId: z.uuid(),
    /** Omit to add a note; give it to edit one. */
    noteId: z.uuid().optional(),
    body: z.string().trim().min(1).max(5000),
    visibility: z.enum(['internal', 'client']).default('internal'),
  }),
  describe: (i) => (i.noteId ? `Edit note ${i.noteId}` : `Add a note on site ${i.siteId}`),
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden(
        'work.note.save (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const project = await findActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    const before = i.noteId ? await lockActiveNote(ctx.tx, i.noteId) : undefined;
    if (i.noteId && before?.siteId !== project.id) throw new NotFound('project_note', i.noteId);
    const id = before?.id ?? ctx.newId();
    const saved = { body: i.body, visibility: i.visibility, updatedBy: ctx.actor.id, updatedAt: ctx.now };
    if (before) await updateNote(ctx.tx, id, saved);
    else
      await insertNote(ctx.tx, {
        id,
        clientId: project.clientId,
        siteId: project.id,
        ...saved,
        createdBy: ctx.actor.id,
        createdAt: ctx.now,
      });
    await insertNoteVersion(ctx.tx, {
      id: ctx.newId(),
      clientId: project.clientId,
      noteId: id,
      body: i.body,
      visibility: i.visibility,
      editedBy: ctx.actor.id,
      editedAt: ctx.now,
    });
    ctx.emit('work.note.saved', { noteId: id, siteId: project.id }, project.clientId);
    return {
      result: { id },
      audit: {
        objectType: 'project_note',
        objectId: id,
        clientId: project.clientId,
        before: before ? { body: before.body, visibility: before.visibility } : null,
        after: { body: i.body, visibility: i.visibility },
      },
    };
  },
});

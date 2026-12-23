// intake.restrictedNote.add / intake.restrictedNote.archive — SOP-DEL-01 §6 group F, SOP-DEL-02 "11_Internal Notes"
// (E2 AC7, D-28): verbal commitments, concessions, relationship map, history, for the project's Sales owner, its PM, the
// Delivery Director and the sponsor. PostgreSQL decides who (0010); here it only gets a clear answer. A note is never
// edited: a new one corrects it, an obsolete one is archived. Its text goes into neither the audit nor an event, which
// more people read; both say only that there is a note.
import { z } from 'zod';
import { defineCommand, Forbidden, NotFound } from '../../kernel/index.ts';
import { intakePermissions } from '../permissions.ts';
import {
  archiveRestrictedNote as archiveRow,
  insertRestrictedNote,
  lockActiveSite,
  lockRestrictedNote,
  mayReadRestricted,
} from '../repository.ts';

export const addRestrictedNote = defineCommand({
  name: 'intake.restrictedNote.add',
  permission: intakePermissions.addRestrictedNote,
  input: z.object({
    siteId: z.uuid(),
    /** The group F item it records: F1 verbal commitments, F2 concessions, F3 relationships, F4 history, F5 health. */
    itemCode: z.enum(['F1', 'F2', 'F3', 'F4', 'F5']).optional(),
    body: z.string().trim().min(1).max(4000),
  }),
  describe: (i) => `Add a restricted note to site ${i.siteId}`,
  handle: async (ctx, i) => {
    const project = await lockActiveSite(ctx.tx, i.siteId);
    if (!project) throw new NotFound('site', i.siteId);
    if (!(await mayReadRestricted(ctx.tx, project.id)))
      throw new Forbidden(
        'restricted notes: the Sales owner, the PM, the Delivery Director, the sponsor (D-28)',
      );
    const id = ctx.newId();
    const itemCode = i.itemCode ?? null;
    await insertRestrictedNote(ctx.tx, {
      id,
      clientId: project.clientId,
      siteId: project.id,
      itemCode,
      body: i.body,
      authorId: ctx.actor.id,
      createdAt: ctx.now,
    });
    return {
      result: { id },
      audit: {
        objectType: 'restricted_note',
        objectId: id,
        clientId: project.clientId,
        before: null,
        after: { siteId: project.id, itemCode },
      },
    };
  },
});

export const archiveRestrictedNote = defineCommand({
  name: 'intake.restrictedNote.archive',
  permission: intakePermissions.archiveRestrictedNote,
  input: z.object({ noteId: z.uuid() }),
  describe: (i) => `Archive restricted note ${i.noteId}`,
  handle: async (ctx, i) => {
    // Who may not read it does not learn that it exists.
    const note = await lockRestrictedNote(ctx.tx, i.noteId);
    if (!note) throw new NotFound('restricted_note', i.noteId);
    await archiveRow(ctx.tx, note.id, ctx.now);
    return {
      result: { id: note.id },
      audit: {
        objectType: 'restricted_note',
        objectId: note.id,
        clientId: note.clientId,
        before: { archived: false },
        after: { archived: true },
      },
    };
  },
});

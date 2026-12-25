// files permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const filesPermissions = {
  storeFile: permission('files.file.store', {
    description:
      'Record a file stored in object storage for a project record (proposal, PO, invoice, quotation, drawing, Market Input), with hash, size, type and SOP-DEL-02 folder (D-46). From a person it is confirmed at once and a new version archives the previous one; from an AI agent it waits for a person, and the confirmed version stays in force until then. Engineers: only the files of a device log (D-76).',
    roles: ['director', 'pm', 'finance', 'sales', 'rnd'],
  }),
  confirmFile: permission('files.file.confirm', {
    description:
      'Confirm a file an AI agent, the market link or a mail brought in (a person only, never an agent); the version it replaces is archived. Only a confirmed file may go to DingTalk (D-46).',
    roles: ['director', 'pm', 'finance'],
  }),
  rejectFile: permission('files.file.reject', {
    description:
      "Refuse a file an AI agent, a mail or an installer brought in, with a reason (a person only): it is archived, and the confirmed version before it stays in force. Not a market's file of a form, nor a version already in DingTalk.",
    roles: ['director', 'pm', 'finance'],
  }),
  requestUpload: permission('files.upload.request', {
    description:
      'Put a confirmed file into its DingTalk project folder by SOP-DEL-02 ("Put in folder", D-46): the worker uploads it and records the DingTalk link. A person only.',
    roles: ['director', 'pm', 'finance'],
  }),
  siteFiles: permission('files.siteFiles.read', {
    description:
      'The files of one project (D-46): name, SOP-DEL-02 folder, version, who confirmed it, whether it is in DingTalk with its link, and the upload state. Staff only.',
    roles: ['director', 'pm', 'sales', 'finance', 'management', 'sponsor'],
  }),
  storedCopy: permission('files.storedCopy.read', {
    description:
      'Open the copy of a project file kept in OCS, for example a photo to check before confirming it (D-46). Staff only. R&D: only the files of a device log (D-76).',
    roles: ['director', 'pm', 'sales', 'finance', 'management', 'sponsor', 'rnd'],
  }),
  pendingUploads: permission('files.pendingUploads.read', {
    description:
      'For the upload worker (D-46): files a person asked to put into DingTalk, each with its SOP-DEL-02 folder path, file name and stored copy.',
    roles: ['system'],
  }),
  recordUpload: permission('files.upload.record', {
    description:
      'For the upload worker (D-46): record that a file is in its DingTalk folder (link, version), or that an attempt failed; after 5 failures the upload stops and the PM is alerted.',
    roles: ['system'],
  }),
  copies: permission('files.copies.read', {
    description:
      'For OCS itself (D-97): the cached copies of files that are in DingTalk — one by its file, those not used and not checked for a number of days, or all.',
    roles: ['system'],
  }),
  recordCopy: permission('files.copy.record', {
    description:
      'For OCS itself (D-97): record that a cached copy was opened, what reading the file back from DingTalk gave, that the copy left the server (only after the same file came back) or was fetched again.',
    roles: ['system'],
  }),
  takeVersion: permission('files.version.take', {
    description:
      'For OCS itself (D-97): a file changed in its DingTalk folder becomes the next version of the same file, waiting for a person to confirm it; the version before is archived.',
    roles: ['system'],
  }),
  linkAudited: permission('files.audited.link', {
    description:
      'After a PM reviewed the audit of the existing DingTalk folders (D-46): link the matched files to their projects, by their DingTalk link (no EU copy, D-09). A person only; a file already known is skipped.',
    roles: ['director', 'pm'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

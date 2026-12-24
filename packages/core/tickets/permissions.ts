// tickets permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const ticketsPermissions = {
  syncTickets: permission('tickets.platform.syncTickets', {
    description:
      "Take over one complete read of the platform team's ticket centre (system only, E6 AC7, D-65). Never changes which client or project a ticket is linked to.",
    roles: ['system'],
  }),
  recordSyncFailure: permission('tickets.platform.recordSyncFailure', {
    description:
      'Record that the ticket centre could not be read, so the screen says the tickets are old (system only, D-65)',
    roles: ['system'],
  }),
  autoLink: permission('tickets.platform.autoLink', {
    description:
      'Link new tickets the way people linked the same account, store or device before (system only, D-65)',
    roles: ['system'],
  }),
  linkTicket: permission('tickets.platform.linkTicket', {
    description: 'Link a ticket to a project, or to a country of a client (E6 AC7, D-65)',
    roles: ['director', 'pm'],
  }),
  unlinkTicket: permission('tickets.platform.unlinkTicket', {
    description: 'Archive a wrong ticket link (D-65)',
    roles: ['director', 'pm'],
  }),
  ticketList: permission('tickets.platform.list', {
    description:
      'The tickets of the ticket centre with their links and the time of the last good read (staff, E6 AC7)',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor', 'ai_agent'],
  }),
  sendMessage: permission('tickets.message.send', {
    description: 'Send a comment to a platform ticket; the client reads it. A person only (D-65 (3))',
    roles: ['director', 'pm'],
  }),
  claimMessage: permission('tickets.message.claim', {
    description: 'Take the next ticket comment to send, once (system only, D-65 (3))',
    roles: ['system'],
  }),
  finishMessage: permission('tickets.message.finish', {
    description: 'Record whether a ticket comment arrived; a person settles an unclear one (D-65 (3))',
    roles: ['system', 'director', 'pm'],
  }),
  messageList: permission('tickets.message.list', {
    description: 'The comments OCS sent to a ticket and who wrote them (staff, D-65 (3))',
    roles: ['director', 'pm', 'sales', 'rnd', 'sponsor'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

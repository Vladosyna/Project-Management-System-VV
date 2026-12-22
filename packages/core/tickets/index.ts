// tickets — Tickets of the platform team's ticket centre, read into OCS and linked to clients and projects (D-65)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { ticketsPermissions } from './permissions.ts';
export { syncTickets } from './commands/sync-tickets.ts';
export { autoLink } from './commands/auto-link.ts';
export { linkTicket } from './commands/link-ticket.ts';
export { unlinkTicket } from './commands/unlink-ticket.ts';
export { ticketList } from './queries/ticket-list.ts';
export { recordSyncFailure } from './commands/record-sync-failure.ts';
export { sendMessage } from './commands/send-message.ts';
export { claimMessage } from './commands/claim-message.ts';
export { finishMessage } from './commands/finish-message.ts';
export { messageList } from './queries/message-list.ts';

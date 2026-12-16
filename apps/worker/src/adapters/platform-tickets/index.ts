// Platform ticket centre adapter (D-65, docs/ocs/integrations/platform-tickets-api.md): read only.
export { createPlatformTickets, TicketCenterError } from './client.ts';
export type { ClientOptions, PlatformTickets, TicketCredentials } from './client.ts';
export { fakePlatformTickets } from './fake.ts';
export type { CenterTicket } from './schema.ts';

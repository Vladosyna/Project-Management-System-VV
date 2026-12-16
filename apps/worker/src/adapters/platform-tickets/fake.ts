// In-memory ticket centre for tests and local development (ocs-integration §1). There is no test environment on their
// side (D-65). Anonymised data only; `fail` simulates an outage.
import { TicketCenterError, type PlatformTickets } from './client.ts';
import type { CenterTicket } from './schema.ts';

export function fakePlatformTickets(tickets: CenterTicket[]): PlatformTickets & { fail: boolean } {
  return {
    fail: false,
    allTickets() {
      return this.fail
        ? Promise.reject(new TicketCenterError('list: HTTP 502'))
        : Promise.resolve([...tickets]);
    },
  };
}

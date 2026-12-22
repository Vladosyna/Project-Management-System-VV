// The views of the ticket list (D-65): what nobody linked yet, what concerns my stores, everything.
import type { PlatformTicket, SiteSummary, TicketList } from './api.ts';

export const TICKET_VIEWS = ['unlinked', 'mine', 'all'] as const;
export type TicketView = (typeof TICKET_VIEWS)[number];
export const ticketViewOf = (value: string): TicketView =>
  TICKET_VIEWS.find((v) => v === value) ?? 'unlinked';

/** The links of a ticket that concern this person's stores; a link to a country concerns every store of it. */
export function linksOnMine(x: PlatformTicket, sites: readonly SiteSummary[], userId: string) {
  const mine = sites.filter((s) => s.pmId === userId);
  return x.links.filter((l) =>
    mine.some((s) =>
      l.siteId ? s.id === l.siteId : s.clientId === x.clientId && s.countryCode === l.countryCode,
    ),
  );
}

export function inTicketView(
  x: PlatformTicket,
  view: TicketView,
  sites: readonly SiteSummary[],
  userId: string,
): boolean {
  if (view === 'unlinked') return x.links.length === 0;
  return view === 'all' || linksOnMine(x, sites, userId).length > 0;
}

/** The centre is read every 5 minutes: after half an hour without a good read the list is old. */
export const isStale = (sync: TicketList['sync'], now: number): boolean =>
  sync.lastOkAt === null || now - Date.parse(sync.lastOkAt) > 30 * 60_000;

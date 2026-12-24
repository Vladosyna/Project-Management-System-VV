// The views of the ticket list (D-65): what nobody linked yet, what concerns my stores, everything.
import type { PlatformTicket, SiteSummary, TicketList } from './api.ts';
import { isMyStore } from './my-stores.ts';

export const TICKET_VIEWS = ['unlinked', 'mine', 'all'] as const;
export type TicketView = (typeof TICKET_VIEWS)[number];
export const ticketViewOf = (value: string): TicketView =>
  TICKET_VIEWS.find((v) => v === value) ?? 'unlinked';

/** The links of a ticket that concern this person's stores; a link to a country concerns every store of it. */
export function linksOnMine(x: PlatformTicket, sites: readonly SiteSummary[], userId: string) {
  const mine = sites.filter((s) => isMyStore(s, userId));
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

const DAY_MS = 86_400_000;
/** Tickets linked to this person's stores in the last seven days: the notice of D-65 (2), inside OCS only. */
export function newOnMine(
  tickets: readonly PlatformTicket[],
  sites: readonly SiteSummary[],
  userId: string,
  now: number,
): number {
  return tickets.filter((x) =>
    linksOnMine(x, sites, userId).some((l) => now - Date.parse(l.linkedAt) < 7 * DAY_MS),
  ).length;
}

/** The centre is read every 5 minutes: after half an hour without a good read the list is old. */
export const isStale = (sync: TicketList['sync'], now: number): boolean =>
  sync.lastOkAt === null || now - Date.parse(sync.lastOkAt) > 30 * 60_000;

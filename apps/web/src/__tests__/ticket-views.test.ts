import { expect, it } from 'vitest';
import type { PlatformTicket, SiteSummary } from '../api.ts';
import { inTicketView, isStale, newOnMine } from '../ticket-views.ts';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const site = (id: string, countryCode: string, pmId: string | null) =>
  ({ id, clientId: 'A', countryCode, pmId }) as SiteSummary;
const sites = [site('s1', 'ES', 'me'), site('s2', 'FR', 'other')];
const ticket = (siteId: string | null, countryCode: string, linkedAt = '2026-12-21T12:00:00Z') =>
  ({ clientId: 'A', links: [{ siteId, countryCode, linkedAt }] }) as unknown as PlatformTicket;
const loose = { clientId: null, links: [] } as unknown as PlatformTicket;

it('sorts tickets into unlinked, mine and all; a country link concerns every store of it', () => {
  const mine = (x: PlatformTicket) => inTicketView(x, 'mine', sites, 'me');
  expect([ticket('s1', 'ES'), ticket(null, 'ES'), ticket('s2', 'FR'), ticket(null, 'FR')].map(mine)).toEqual([
    true,
    true,
    false,
    false,
  ]);
  expect(inTicketView(loose, 'unlinked', sites, 'me')).toBe(true);
  expect(inTicketView(ticket('s1', 'ES'), 'unlinked', sites, 'me')).toBe(false);
});

it('counts what was linked to my stores in the last seven days', () => {
  const old = ticket('s1', 'ES', '2026-12-10T12:00:00Z');
  expect(newOnMine([ticket('s1', 'ES'), old, ticket('s2', 'FR'), loose], sites, 'me', NOW)).toBe(1);
});

it('is old after half an hour without a good read, and when it was never read', () => {
  const sync = (lastOkAt: string | null) => ({ lastOkAt });
  expect(isStale(sync('2026-12-22T11:55:00Z'), NOW)).toBe(false);
  expect(isStale(sync('2026-12-22T11:00:00Z'), NOW)).toBe(true);
  expect(isStale(sync(null), NOW)).toBe(true);
});

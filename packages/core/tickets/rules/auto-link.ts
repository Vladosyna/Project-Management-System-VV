// D-65 (2), contract platform-tickets-api.md §4: when a ticket may be linked without asking a person. Pure: the caller
// brings what people linked before and the stores of the clients concerned.
// - A device SN or store code that people linked before leads to the same store or country again.
// - The account names the client only. One account serves many stores, so it never chooses the store, except for a
//   ticket with neither SN nor store code, when a person linked such a ticket before and the account always went there.
// - Any disagreement goes to a person, with every candidate client.

export interface TicketKeys {
  readonly accountName: string | null;
  readonly storeCode: string | null;
  readonly deviceSn: string | null;
}
/** An active link a person made, with the identifiers of its ticket. */
export interface PastLink extends TicketKeys {
  readonly linkId: string;
  readonly clientId: string;
  readonly countryCode: string;
  readonly siteId: string | null;
}
export interface Store {
  readonly id: string;
  readonly clientId: string;
  readonly countryCode: string;
  readonly projectId: string;
  readonly name: string;
}
export interface AutoLink {
  readonly clientId: string;
  readonly countryCode: string;
  readonly siteId: string | null;
  readonly basis: 'device_sn' | 'store_code' | 'account' | 'store_match';
  /** The earlier link it follows. */
  readonly followed: string;
}
export type AutoLinkDecision =
  { readonly link: AutoLink } | { readonly link: null; readonly candidateClientIds: readonly string[] };

const norm = (v: string | null) => v?.trim().toLowerCase() ?? '';
const place = (l: PastLink) => `${l.clientId}:${l.countryCode}:${l.siteId ?? ''}`;

export function decideAutoLink(
  ticket: TicketKeys,
  past: readonly PastLink[],
  stores: readonly Store[],
): AutoLinkDecision {
  const matching = (key: keyof TicketKeys) =>
    norm(ticket[key]) === '' ? [] : past.filter((l) => norm(l[key]) === norm(ticket[key]));
  const bySn = matching('deviceSn');
  const byCode = matching('storeCode');
  const byAccount = matching('accountName');
  const clients = [...new Set([...bySn, ...byCode, ...byAccount].map((l) => l.clientId))];
  const ask = { link: null, candidateClientIds: clients };
  const [clientId] = clients;
  if (clientId === undefined || clients.length > 1) return ask;

  const follow = (links: readonly PastLink[], basis: AutoLink['basis']): AutoLinkDecision => {
    const [first] = links;
    if (!first || new Set(links.map(place)).size > 1) return ask;
    const { countryCode, siteId, linkId } = first;
    return { link: { clientId, countryCode, siteId, basis, followed: linkId } };
  };
  const exact = [...bySn, ...byCode];
  if (exact.length > 0) return follow(exact, bySn.length > 0 ? 'device_sn' : 'store_code');

  const code = norm(ticket.storeCode);
  if (code !== '') {
    const [store, another] = stores.filter(
      (s) => s.clientId === clientId && (norm(s.projectId) === code || norm(s.name) === code),
    );
    const [from] = byAccount;
    if (!store || another || !from) return ask;
    const { id: siteId, countryCode } = store;
    return { link: { clientId, countryCode, siteId, basis: 'store_match', followed: from.linkId } };
  }
  const alike = byAccount.some((l) => norm(l.deviceSn) === '' && norm(l.storeCode) === '');
  return norm(ticket.deviceSn) === '' && alike ? follow(byAccount, 'account') : ask;
}

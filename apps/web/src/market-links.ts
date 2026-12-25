// MI-5 (D-37 decision 1): the staff side of a market's link: see it, issue it, revoke it.
export interface MarketLinks {
  /** False until the security review: the link would open nothing, so none is offered. */
  readonly open: boolean;
  readonly links: readonly {
    readonly id: string;
    readonly countryCode: string;
    /** D-99: whose people may sign in. */
    readonly emailDomains: readonly string[];
    readonly state: 'active' | 'expired' | 'revoked';
    readonly createdAt: string;
    readonly expiresAt: string;
  }[];
}

/** Undefined for a person who may not see the links. */
export async function loadMarketLinks(clientId: string): Promise<MarketLinks | undefined> {
  const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/market-links`);
  if (res.status === 403) return undefined;
  if (!res.ok) throw new Error(`GET market links → ${String(res.status)}`);
  return (await res.json()) as MarketLinks;
}

async function post(path: string, body: unknown) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.ok ? ((await res.json()) as { link?: string }) : undefined;
}
/** The link itself is returned once; undefined when it was refused. */
export const issueMarketLink = async (
  clientId: string,
  input: { countryCode: string; lastDay: string; emailDomains: readonly string[] },
) => (await post(`/api/clients/${encodeURIComponent(clientId)}/market-links`, input))?.link;
export const revokeMarketLink = async (linkId: string, reason: string) =>
  (await post(`/api/market-links/${encodeURIComponent(linkId)}/revoke`, { reason })) !== undefined;

/** "@client-a.example, client-b.example" as a list of domains. */
export const domainsIn = (text: string) =>
  text
    .split(/[\s,;]+/)
    .map((d) => d.slice(d.lastIndexOf('@') + 1).toLowerCase())
    .filter((d) => d !== '');

/** The last day a link works, as the person gave it: it expires at the end of that day (UTC). */
export const lastDayOf = (expiresAt: string) =>
  new Date(Date.parse(expiresAt) - 86_400_000).toISOString().slice(0, 10);

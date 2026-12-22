// MI-5: the stores a market proposed, for the person who decides (Decisions → Records to confirm).
export interface StoreProposal {
  readonly id: string;
  readonly countryCode: string;
  readonly name: string;
  readonly cityName: string;
  readonly address: string | null;
  readonly openingOn: string | null;
  readonly note: string | null;
  readonly proposedBy: string;
  /** The forms the market's other stores have open: opened with the store unless unticked. */
  readonly forms: readonly { readonly templateId: string; readonly name: string }[];
}
export async function loadStoreProposals(): Promise<StoreProposal[]> {
  const res = await fetch('/api/store-proposals', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`GET store proposals → ${String(res.status)}`);
  return (await res.json()) as StoreProposal[];
}

/** 409: the store exists already or somebody decided first; 422: the city code does not fit SOP-DEL-02 §3. */
const OUTCOME: Record<number, 'ok' | 'forbidden' | 'exists' | 'code'> = {
  200: 'ok',
  403: 'forbidden',
  409: 'exists',
  422: 'code',
};
export async function decideStoreProposal(id: string, input: Record<string, unknown>) {
  const res = await fetch(`/api/store-proposals/${encodeURIComponent(id)}/decide`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  return OUTCOME[res.status] ?? ('failed' as const);
}

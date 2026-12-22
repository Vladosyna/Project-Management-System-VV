// E15: client quotations — the calls of the list, the draft form and the document.

export interface QuotationRow {
  readonly id: string;
  readonly clientId: string;
  readonly countryCode: string;
  readonly number: string;
  readonly title: string;
  readonly issueDate: string;
  readonly total: string;
  readonly currency: string;
  readonly status: 'draft' | 'sent';
  readonly sentBy: string | null;
  readonly sentOn: string | null;
  readonly stores: readonly string[];
}
export interface QuotationDocument {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly issueDate: string;
  readonly seller: Record<string, string>;
  readonly buyer: Record<string, string>;
  readonly bank: Record<string, string>;
  readonly terms: readonly string[];
  readonly lines: readonly { label: string; unitPrice: string; units: number; subtotal: string }[];
  readonly stores: readonly { projectId: string; name: string; cityName: string }[];
  readonly currency: string;
  readonly taxMode: 'reverse_charge' | 'ddp_local_vat';
  readonly total: string;
  readonly status: 'draft' | 'sent';
  readonly internal: { standardHours: number; quotedHours: number; hoursReason: string | null };
}

async function get<T>(path: string): Promise<T | 'forbidden'> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (res.status === 403) return 'forbidden';
  if (!res.ok) throw new Error(`GET ${path} → ${String(res.status)}`);
  return (await res.json()) as T;
}
export const loadQuotations = () => get<QuotationRow[]>('/api/quotations');
export const loadQuotation = (id: string) =>
  get<QuotationDocument>(`/api/quotations/${encodeURIComponent(id)}`);

/** The new quotation, or the server's reason for refusing (it names the store or the model). */
export async function draftQuotation(
  input: Record<string, unknown>,
): Promise<{ id: string; number: string } | { refused: string }> {
  const res = await fetch('/api/quotations', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const body = (await res.json().catch(() => ({}))) as { id: string; number: string; message?: string };
  return res.ok ? body : { refused: body.message ?? '' };
}

/** Takes a wrong draft out of the list; the reason goes to the audit log. */
export async function archiveQuotation(id: string, reason: string): Promise<'ok' | 'failed'> {
  const res = await fetch(`/api/quotations/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  return res.ok ? 'ok' : 'failed';
}

export async function markQuotationSent(id: string): Promise<'ok' | 'forbidden'> {
  const res = await fetch(`/api/quotations/${encodeURIComponent(id)}/sent`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (res.status === 403) return 'forbidden';
  if (!res.ok && res.status !== 409) throw new Error(`mark sent → ${String(res.status)}`);
  return 'ok';
}

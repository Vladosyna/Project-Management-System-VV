// I1 (D-58): what we owe an installer by OCS's own records against the agreed terms. Open = a confirmed invoice without a
// payment request (E12 AC7): OCS does not see bank payments, so nothing here says "paid". Pure.
export interface OpenInvoice {
  readonly reference: string;
  /** YYYY-MM-DD. */
  readonly invoiceDate: string;
  /** Hundredths of the currency. */
  readonly cents: number;
  readonly currency: string;
}
export interface Terms {
  readonly currency: string;
  readonly limitCents: number | null;
  readonly paymentDays: number | null;
}

const DAY = 86_400_000;
export const dueOn = (invoiceDate: string, days: number) =>
  new Date(Date.parse(invoiceDate) + days * DAY).toISOString().slice(0, 10);

export function openBalance(invoices: readonly OpenInvoice[], terms: Terms, today: string) {
  const own = invoices.filter((i) => i.currency === terms.currency);
  const cents = own.reduce((sum, i) => sum + i.cents, 0);
  const days = terms.paymentDays;
  return {
    cents,
    overLimit: terms.limitCents !== null && cents > terms.limitCents,
    /** Never converted silently: an invoice in another currency is named instead. */
    otherCurrency: invoices.filter((i) => i.currency !== terms.currency).map((i) => i.reference),
    /** Past the agreed payment days and still without a payment request; the day itself is in time. */
    overdue:
      days === null ? [] : invoices.filter((i) => dueOn(i.invoiceDate, days) < today).map((i) => i.reference),
  };
}

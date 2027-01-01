// E12 AC2 — what the site page of a store tells an installer, for the page a person prints and the copy shown in the
// cabinet: the planned devices, the site answers and the readiness items. No price, name or contact (rules 5 and 7).
import { installerFacts } from '../forms/index.ts';
import type { QueryContext } from '../kernel/index.ts';
import { plannedLines } from '../quotations/index.ts';

export async function storePageContent(
  tx: QueryContext['tx'],
  store: { id: string; clientId: string; countryCode: string },
) {
  const { facts, readiness } = await installerFacts(tx, store);
  return { devices: await plannedLines(tx, store.id), facts, readiness };
}

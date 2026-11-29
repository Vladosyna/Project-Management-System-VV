// D-44 (3), D-45 (1) — a client PO or a client invoice may cover a batch of stores of one client in one country
// (commercial_record_site_link). A DPIA is per store or per country (D-45 (3)), never linked store by store.
export const batchRecordsRule = {
  cite: 'D-45 (1)',
  /** The record kinds that may be linked to further stores. */
  kinds: ['client_po', 'client_invoice'],
} as const;

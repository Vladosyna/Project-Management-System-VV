// R49 (D-85) — when a value of a store is "to confirm". As with documents (SOP-DEL-02 §9, one current version in place), OCS uses one value; a source that
// states another one puts it in doubt until a person settles which is valid.
export interface Statement {
  readonly value: string;
  readonly settledValue: string | null;
  /** What OCS used when it was settled. */
  readonly usedValue: string | null;
  readonly settledAt: Date | null;
}

/**
 * confirm: an open statement differs from the value OCS uses. change: a person settled on another value and OCS still uses
 * the old one. agreed: neither; also once the record was changed later.
 */
export function factState(used: string | null, statements: readonly Statement[]) {
  if (statements.some((s) => s.settledAt === null && s.value !== used)) return 'confirm' as const;
  const last = statements
    .filter((s) => s.settledAt !== null)
    .sort((a, b) => Number(b.settledAt) - Number(a.settledAt))[0];
  const pending = last && last.settledValue !== used && last.usedValue === used;
  return pending ? ('change' as const) : ('agreed' as const);
}

// R41 (domain/rules.md §41, P1; D-62, Vlad 9 Dec) — "PO exceeded: the stores a confirmed client PO covers add up to
// more than the PO amount, by the calculated amounts or by the sent quotations". An alert for the PM, never a block.
// The evaluator reads only this config.
export const poOverrunRule = {
  cite: 'R41 (domain/rules.md §41, D-62)',
  sopVersion: '1.0',
  level: 'P1',
} as const;

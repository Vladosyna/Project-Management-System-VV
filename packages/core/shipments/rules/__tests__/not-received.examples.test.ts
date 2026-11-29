// R2 (domain/rules.md §2) — examples: input → expected decision, with the boundary (exactly ETA + 3 days).
import { describe, expect, it } from 'vitest';
import { notReceived } from '../not-received.ts';
import { notReceivedRule } from '../not-received.config.ts';

const examples = [
  { status: 'in_transit', eta: '2026-11-20', today: '2026-11-23', due: false },
  { status: 'in_transit', eta: '2026-11-20', today: '2026-11-24', due: true },
  { status: 'in_transit', eta: '2026-11-29', today: '2026-12-03', due: true },
  { status: 'in_transit', eta: null, today: '2026-12-31', due: false },
  { status: 'delivered', eta: '2026-11-01', today: '2026-11-24', due: false },
  { status: 'customs_hold', eta: '2026-11-01', today: '2026-11-24', due: false },
] as const;

describe(`${notReceivedRule.cite} not received`, () => {
  it.each(examples)('$status, ETA $eta, today $today → $due', ({ status, eta, today, due }) => {
    expect(notReceived({ status, eta }, today)).toBe(due);
  });
});

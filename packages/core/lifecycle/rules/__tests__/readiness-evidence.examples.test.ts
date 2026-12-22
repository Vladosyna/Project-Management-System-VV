// R31 (D-34 C3) — examples: input → items without evidence. Boundary: exactly D−2 is checked, D−3 is not.
import { describe, expect, it } from 'vitest';
import { readinessItemsWithoutEvidence } from '../readiness-evidence.ts';
import { readinessEvidenceRule } from '../readiness-evidence.config.ts';

const photo = { key: 'cables', hasFile: true };
const written = { key: 'ladder', value: { answer: 'yes', evidence: 'Ladder on site' }, hasFile: false };
const yesOnly = { key: 'switch', value: { answer: 'yes' }, hasFile: false };
const blank = { key: 'access', value: { answer: 'yes', evidence: '  ' }, hasFile: false };
const unanswered = { key: 'ips', hasFile: false };
const items = [photo, written, yesOnly, blank, unanswered];

const examples = [
  { name: 'D−2, gaps', days: 2, reached: [], expected: ['switch', 'access', 'ips'] },
  { name: 'on the day', days: 0, reached: [], expected: ['switch', 'access', 'ips'] },
  { name: 'D−3, not yet due', days: 3, reached: [], expected: [] },
  { name: 'no planned date', days: null, reached: [], expected: [] },
  { name: 'installed', days: 1, reached: ['installed'], expected: [] },
] as const;

describe(`${readinessEvidenceRule.cite} readiness evidence`, () => {
  it.each(examples)('$name', ({ days, reached, expected }) => {
    expect(readinessItemsWithoutEvidence({ workingDaysToInstallation: days, reached, items })).toEqual(
      expected,
    );
  });

  it('every item with a photo or written evidence → nothing missing', () => {
    expect(
      readinessItemsWithoutEvidence({ workingDaysToInstallation: 1, reached: [], items: [photo, written] }),
    ).toEqual([]);
  });
});

it('D-70: an item that does not apply or comes later without blocking raises no alert; a blocking one does', () => {
  const later = (blocks: boolean) => ({ done: false, later: { on: '2026-12-20', blocks } });
  const items = [
    { key: 'permits', value: { done: false, notApplicable: 'Street store' }, hasFile: false },
    { key: 'ladder', value: later(false), hasFile: false },
    { key: 'switch', value: later(true), hasFile: false },
  ];
  expect(readinessItemsWithoutEvidence({ workingDaysToInstallation: 1, reached: [], items })).toEqual([
    'switch',
  ]);
});

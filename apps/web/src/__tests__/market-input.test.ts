// MI-2 (D-37): the staff Market input tab — which fields show and in what order (the missing required ones first, then
// the rest in template order; a field whose condition is not met is hidden), and what a typed entry saves as.
// Anonymised data only.
import { describe, expect, it } from 'vitest';
import type { MarketField, MarketForm } from '../api.ts';
import {
  answerText,
  awaitsAgreement,
  checklistEntry,
  checklistValue,
  answerFrom,
  promisedOn,
  shownFields,
} from '../market-input.ts';

const field = (key: string, over: Partial<MarketField> = {}): MarketField => ({
  key,
  section: 'A1',
  labelEn: key,
  labelZh: key,
  type: 'text',
  requirement: 'required',
  options: null,
  guidanceEn: null,
  guidanceZh: null,
  applies: true,
  required: true,
  pending: false,
  answer: null,
  files: [],
  comments: [],
  answeredBy: 'market',
  ...over,
});

const form = (fields: MarketField[], missing: string[]): MarketForm => ({
  id: 'r',
  siteId: 's',
  status: 'in_progress',
  dueOn: null,
  submitted: false,
  revisions: [],
  recheck: [],
  template: { name: 'Market Input', version: 1 },
  progress: { answered: 0, required: 0, tbc: 0 },
  missing,
  tbc: [],
  off: [],
  fields,
});

describe('shownFields (MI-2)', () => {
  it('puts the missing required fields first, keeps the rest in order, and hides fields that do not apply', () => {
    const f = form(
      [
        field('store_contact', {
          answer: { value: 'Store manager', via: 'staff', at: '2026-12-01T10:00:00Z' },
        }),
        field('poe'),
        field('poe_ports', { applies: false, required: false }),
        field('opening_hours', { requirement: 'optional', required: false }),
        field('landlord'),
      ],
      ['poe', 'landlord'],
    );
    expect(shownFields(f).map((x) => [x.field.key, x.missing])).toEqual([
      ['poe', true],
      ['landlord', true],
      ['store_contact', false],
      ['opening_hours', false],
    ]);
  });
});

describe('answerFrom (MI-2)', () => {
  it('turns a typed entry into the value the field type takes; an empty entry saves nothing', () => {
    expect(answerFrom('text', '  Store manager ')).toBe('Store manager');
    expect(answerFrom('text', '   ')).toBeUndefined();
    expect(answerFrom('number', '12')).toBe(12);
    expect(answerFrom('number', 'x')).toBeUndefined();
    expect(answerFrom('yes_no_tbc', 'tbc')).toBe('tbc');
    expect(answerFrom('attachment_slot', 'to_be_provided')).toEqual({ status: 'to_be_provided' });
    expect(answerFrom('date_window', '2026-12-10/2026-12-12')).toEqual({
      from: '2026-12-10',
      to: '2026-12-12',
    });
    expect(answerFrom('date_window', '2026-12-10/')).toBeUndefined();
  });
});

it('a checklist item is typed and read back the same (D-70); it waits for its date or reason', () => {
  const values = [
    { done: true, evidence: 'E-mail of 3 Dec' },
    { done: false },
    { done: false, later: { on: '2026-12-20', blocks: true } },
    { done: false, later: { on: '2026-12-20', blocks: false } },
    { done: false, notApplicable: 'Street store' },
  ];
  for (const v of values) expect(checklistValue(checklistEntry(v))).toEqual(v);
  expect(checklistValue({ choice: 'later', on: '', text: '' })).toBeUndefined();
  expect(checklistValue({ choice: 'na', on: '', text: ' ' })).toBeUndefined();
});

it('the market\'s "later, does not block" waits; what the PM saves by agreeing no longer does (D-70 (2))', () => {
  const later = { on: '2027-01-15', blocks: false };
  const fromMarket = { done: false, later: { ...later, agreed: false } };
  expect(awaitsAgreement(fromMarket)).toBe(true);
  const agreed = checklistValue(checklistEntry(fromMarket));
  expect(agreed).toEqual({ done: false, later });
  expect([agreed, null, undefined, 'yes'].map(awaitsAgreement)).toEqual([false, false, false, false]);
});

it('a file "to be provided" shows the day it is promised for (R38)', () => {
  const t = (k: string) => k;
  const type = 'attachment_slot';
  expect(answerText(type, { status: 'to_be_provided', on: '2026-12-20' }, t)).toBe(
    'mi.value.to_be_provided · 2026-12-20',
  );
  expect(promisedOn(type, { status: 'to_be_provided' })).toBe('');
  expect(promisedOn(type, { status: 'included' })).toBeNull();
});

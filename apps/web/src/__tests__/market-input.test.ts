// MI-2 (D-37): the staff Market input tab — which fields show and in what order (the missing required ones first, then
// the rest in template order; a field whose condition is not met is hidden), and how a saved answer is shown.
// Anonymised data only.
import { describe, expect, it } from 'vitest';
import type { MarketField, MarketForm } from '../api.ts';
import { entryOf, shownFields } from '../market-input.ts';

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
  ...over,
});

const form = (fields: MarketField[], missing: string[]): MarketForm => ({
  id: 'r',
  siteId: 's',
  status: 'in_progress',
  dueOn: null,
  template: { name: 'Market Input', version: 1 },
  progress: { answered: 0, required: 0, tbc: 0 },
  missing,
  tbc: [],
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

describe('entryOf (MI-2)', () => {
  it('shows a saved answer by its field type; no answer shows nothing', () => {
    expect(entryOf('text', 'Store manager')).toBe('Store manager');
    expect(entryOf('number', 12)).toBe('12');
    expect(entryOf('attachment_slot', { status: 'to_be_provided' })).toBe('to_be_provided');
    expect(entryOf('checklist_item', { done: true })).toBe('true');
    expect(entryOf('date_window', { from: '2026-12-10', to: '2026-12-12' })).toBe('2026-12-10/2026-12-12');
    expect(entryOf('text', undefined)).toBe('');
  });
});

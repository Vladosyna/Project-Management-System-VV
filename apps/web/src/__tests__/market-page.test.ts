// MI-5 (D-37 decision 3): "fill for all open stores" and the overview's counts. Anonymised data only.
import { expect, it } from 'vitest';
import { formSections } from '../market-input.ts';
import {
  byUrgency,
  fillTargets,
  storeProgress,
  type MarketPageField,
  type MarketStore,
} from '../market-page.ts';

const field = (value?: string, over: Partial<MarketPageField> = {}): MarketPageField => ({
  key: 'static_ip',
  section: 'A4',
  labelEn: 'Static IP',
  labelZh: '固定 IP',
  type: 'text',
  requirement: 'required',
  options: null,
  guidanceEn: null,
  guidanceZh: null,
  applies: true,
  required: true,
  pending: false,
  common: true,
  answer: value === undefined ? null : { value, via: 'link', at: '2026-12-22T10:00:00Z' },
  files: [],
  comments: [],
  answeredBy: 'market',
  ...over,
});
const store = (id: string, f: MarketPageField, status = 'in_progress'): MarketStore => ({
  id,
  projectId: `CLIENTA-ES-${id}-001`,
  name: `Store ${id}`,
  city: 'City',
  forms: [
    {
      requestId: `r-${id}`,
      name: 'Market Input',
      status,
      submitted: false,
      toSubmit: [],
      dueOn: '2027-01-15',
      progress: { answered: f.answer ? 1 : 0, required: 1, tbc: 0 },
      missing: f.answer ? [] : [f.key],
      fields: [f],
    },
  ],
});

it('offers the open stores without an answer, names the different ones, and never a submitted one', () => {
  const from = store('A', field('Confirmed'));
  const stores = [
    from,
    store('B', field()),
    store('C', field('Not available')),
    store('D', field('Confirmed')),
    store('E', field(), 'submitted'),
    store('F', field(undefined, { applies: false })),
  ];
  const [form] = from.forms;
  if (!form) throw new Error('no form');
  const r = fillTargets(stores, form, field('Confirmed'));
  expect(r.empty.map((x) => x.requestId)).toEqual(['r-B']);
  expect(r.different.map((s) => s.id)).toEqual(['C']);
  // Nothing to offer for an empty answer or a question that differs by store.
  expect(fillTargets(stores, form, field()).empty).toEqual([]);
  expect(fillTargets(stores, form, field('x', { common: false })).empty).toEqual([]);
});

it('the overview counts the required answers and names what is missing', () => {
  expect(storeProgress(store('B', field()))).toEqual({
    answered: 0,
    required: 1,
    missing: ['Static IP'],
    due: '2027-01-15',
  });
});

it('the stores that need the market come first: returned, then open by date, then the sent ones', () => {
  const dated = (id: string, status: string, dueOn: string): MarketStore => {
    const s = store(id, field(), status);
    return { ...s, forms: s.forms.map((f) => ({ ...f, dueOn })) };
  };
  const stores = [
    dated('A', 'submitted', '2027-01-02'),
    dated('B', 'in_progress', '2027-01-20'),
    dated('C', 'not_started', '2027-01-10'),
    dated('D', 'returned', '2027-01-30'),
  ];
  expect(byUrgency(stores).map((s) => s.id)).toEqual(['D', 'C', 'B', 'A']);
});

it('the sections of the market keep the order of the form and count our unanswered comments', () => {
  const said = (side: 'market' | 'vionvision') => ({ id: side, side, body: 'x', at: '2026-12-28T09:00:00Z' });
  const fields = [
    field('10', { key: 'a', comments: [said('vionvision'), said('market')] }),
    field(undefined, { key: 'b', comments: [said('vionvision')] }),
  ];
  const keys = (asAsked: boolean) =>
    formSections({ missing: ['b'], fields }, asAsked)[0]?.fields.map((x) => x.field.key);
  expect(keys(false)).toEqual(['b', 'a']);
  expect(keys(true)).toEqual(['a', 'b']);
  expect(formSections({ missing: ['b'], fields }, true)).toMatchObject([
    { answered: 1, missing: 1, asked: 1 },
  ]);
});

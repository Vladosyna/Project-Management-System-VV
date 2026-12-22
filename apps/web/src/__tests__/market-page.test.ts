// MI-5 (D-37 decision 3): "fill for all open stores" and the overview's counts. Anonymised data only.
import { expect, it } from 'vitest';
import { fillTargets, storeProgress, type MarketPageField, type MarketStore } from '../market-page.ts';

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

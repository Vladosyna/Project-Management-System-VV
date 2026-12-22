// MI-6: an answer newer than the returned file is not ticked by itself.
import { expect, it } from 'vitest';
import { firstChoice } from '../market-workbook.ts';

it('ticks every change except one on top of a newer answer', () => {
  const change = { label: '', was: null, value: 'x', from: '', to: 'x' };
  const store = { requestId: 'r1', projectId: 'CLIENTA-ES-MAD-001', store: 'Store 01', form: 'Market Input' };
  const changes = [
    { ...change, field: 'contact', newer: false },
    { ...change, field: 'hours', newer: true },
  ];
  expect([...firstChoice({ stores: [{ ...store, changes }], problems: [] })]).toEqual(['r1:contact']);
});

// MI-6 — answers in the file for the client's record read as plain English.
import { expect, it } from 'vitest';
import { plainAnswer } from '../answer-text.ts';

it.each([
  ['text', 'Store manager', 'Store manager'],
  ['number', 3.2, '3.2'],
  ['yes_no_tbc', 'tbc', 'To be confirmed'],
  ['enum', 'no', 'no'],
  [
    'date_window',
    { from: '2027-02-01', to: '2027-02-03', note: 'nights' },
    '2027-02-01 to 2027-02-03, nights',
  ],
  ['attachment_slot', { status: 'to_be_provided', on: '2027-01-20' }, 'To be provided, by 2027-01-20'],
  ['attachment_slot', { status: 'included' }, 'Included'],
  ['checklist_item', { done: true, evidence: 'E-mail of 5 Jan' }, 'In place, E-mail of 5 Jan'],
  ['checklist_item', { done: false }, 'Not in place'],
  ['checklist_item', { done: false, notApplicable: 'No mall' }, 'Does not apply: No mall'],
  [
    'checklist_item',
    { done: false, later: { on: '2027-01-20', blocks: true, agreed: false } },
    'Later, on 2027-01-20 (holds the installation)',
  ],
  ['text', null, ''],
])('%s %j', (type, value, text) => {
  expect(plainAnswer(type, value)).toBe(text);
});

// MI-6 — answers in the file for the client's record read as plain English.
import { describe, expect, it } from 'vitest';
import { answerFromText, plainAnswer } from '../answer-text.ts';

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

describe('answerFromText', () => {
  it.each([
    ['text', 'Person 01, 9 to 18'],
    ['number', 3.5],
    ['date', '2027-01-15'],
    ['date_window', { from: '2027-01-15', to: '2027-01-20', note: 'mornings, please' }],
    ['yes_no_tbc', 'tbc'],
    ['attachment_slot', { status: 'to_be_provided', on: '2027-01-15', note: 'floor plan' }],
    ['attachment_slot', { status: 'included', note: 'by the door' }],
    ['checklist_item', { done: true, evidence: 'photo, 2 m' }],
    ['checklist_item', { done: false }],
    ['checklist_item', { done: false, later: { on: '2027-01-15', blocks: true } }],
    ['checklist_item', { done: false, notApplicable: 'ground floor' }],
  ])('reads back what plainAnswer wrote: %s %j', (type, value) => {
    expect(answerFromText(type, [], plainAnswer(type, value))).toEqual(value);
  });
  it('reads options in any case and never guesses a day', () => {
    expect(answerFromText('enum', ['Ceiling', 'Wall'], 'ceiling')).toBe('Ceiling');
    for (const [type, text] of [
      ['enum', 'floor'],
      ['date', '01/02/2027'],
      ['number', 'three'],
      ['yes_no_tbc', 'maybe'],
      ['checklist_item', 'soon'],
    ] as const)
      expect(answerFromText(type, [], text)).toBeUndefined();
  });
});

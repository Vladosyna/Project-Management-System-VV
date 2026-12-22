// MI-6 — the Excel file of one submission: what it says, and an answer that looks like a formula stays text.
import { expect, it } from 'vitest';
import { readXlsxParts } from '@ocs/testing';
import { submissionXlsx, workbookXlsx } from '../form-file.ts';

it('holds the store, the submission, the answers and what changed; nothing runs as a formula', async () => {
  const file = await submissionXlsx({
    projectId: 'CLIENTA-ES-MAD-001',
    store: 'Store 01',
    city: 'Madrid',
    form: 'Market Input v2',
    revision: 2,
    at: '2027-01-10T09:30:00.000Z',
    by: 'Person 01',
    answers: [{ section: 'A1', question: 'Contact', answer: '=1+1' }],
    changes: [{ question: 'Opening hours', before: '9 to 18', after: '10 to 18', reason: 'Winter hours' }],
  });
  const parts = readXlsxParts(file);
  const strings = parts.get('xl/sharedStrings.xml') ?? '';
  for (const text of [
    'Store 01, Madrid',
    'R2, 2027-01-10 09:30 UTC, by Person 01',
    '=1+1',
    '10 to 18',
    'Winter hours',
  ])
    expect(strings).toContain(text);
  expect(parts.get('xl/worksheets/sheet1.xml')).not.toContain('<f>');
});

it('a market: a sheet per form with a name Excel accepts, a row per store', async () => {
  const store = { projectId: 'CLIENTA-ES-MAD-001', store: 'Store 01', city: 'Madrid' };
  const form = {
    name: 'Market Input: a long name [Client A] v2',
    questions: ['Contact'],
    stores: [
      { ...store, revision: 2, at: '2027-01-10T09:30:00.000Z', answers: ['=1+1'] },
      { ...store, projectId: 'CLIENTA-ES-BCN-001', revision: null, at: null, answers: [''] },
    ],
  };
  const book = { client: 'CLIENTA', countryCode: 'ES', forms: [form, form] };
  const parts = readXlsxParts(await workbookXlsx(book));
  expect(parts.get('xl/workbook.xml')).toContain('name="1 Market Input a long name Clie"');
  expect(parts.get('xl/workbook.xml')).toContain('name="2 Market Input a long name Clie"');
  for (const text of ['R2, 2027-01-10', 'Not submitted', '=1+1', 'Contact'])
    expect(parts.get('xl/sharedStrings.xml')).toContain(text);
  expect(parts.get('xl/worksheets/sheet1.xml')).not.toContain('<f>');
  expect(readXlsxParts(await workbookXlsx({ ...book, forms: [] })).size).toBeGreaterThan(0);
});

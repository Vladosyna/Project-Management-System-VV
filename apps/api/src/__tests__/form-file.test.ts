// MI-6 — the Excel file of one submission: what it says, and an answer that looks like a formula stays text.
import { expect, it } from 'vitest';
import { readXlsxParts } from '@ocs/testing';
import { submissionXlsx } from '../form-file.ts';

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

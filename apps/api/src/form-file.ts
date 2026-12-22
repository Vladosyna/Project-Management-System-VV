// MI-6: one submission of a store's form as an Excel file, for the client's record. A person downloads it and sends it;
// OCS sends nothing (CLAUDE.md rule 4). Every cell is written as text (reports.ts), so an answer is never a formula.
import type { revisionFile } from '@ocs/core/forms';
import writeExcelFile, { type Row } from 'write-excel-file/node';

type Submission = Awaited<ReturnType<typeof revisionFile.handle>>;

const text = (value: string) => (value === '' ? null : { value, type: String, format: '@', wrap: true });
const bold = (value: string) => ({ value, type: String, format: '@', fontWeight: 'bold' as const });

export async function submissionXlsx(s: Submission): Promise<Uint8Array<ArrayBuffer>> {
  const facts: Row[] = [
    ['Store', `${s.store}, ${s.city}`],
    ['Project ID', s.projectId],
    ['Form', s.form],
    ['Submission', `R${String(s.revision)}, ${s.at.slice(0, 16).replace('T', ' ')} UTC, by ${s.by}`],
  ].map(([label = '', value = '']) => [bold(label), text(value)]);
  const changes: Row[] =
    s.changes.length === 0
      ? []
      : [
          [],
          ['Changed in this submission', 'Before', 'After', 'Reason'].map(bold),
          ...s.changes.map((c) => [c.question, c.before, c.after, c.reason].map(text)),
        ];
  const answers: Row[] = [
    [],
    ['Question', 'Answer', 'Part'].map(bold),
    ...s.answers.map((a) => [a.question, a.answer, a.section].map(text)),
  ];
  const buffer = await writeExcelFile([...facts, ...changes, ...answers], {
    sheet: `R${String(s.revision)}`,
    columns: [{ width: 45 }, { width: 50 }, { width: 30 }, { width: 30 }],
  }).toBuffer();
  return new Uint8Array(buffer);
}

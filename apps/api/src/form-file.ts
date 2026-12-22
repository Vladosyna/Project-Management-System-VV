// MI-6: one submission of a store's form as an Excel file, for the client's record. A person downloads it and sends it;
// OCS sends nothing (CLAUDE.md rule 4). Every cell is written as text (reports.ts), so an answer is never a formula.
import type { marketWorkbook, revisionFile } from '@ocs/core/forms';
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

type Workbook = Awaited<ReturnType<typeof marketWorkbook.handle>>;

/** Excel takes at most 31 characters in a sheet's name, none of these, and no name twice. */
const sheetName = (name: string, n: number) =>
  `${String(n + 1)} ${Array.from(name)
    .filter((c) => !'\\/?*[]:'.includes(c))
    .join('')}`
    .slice(0, 31)
    .trim();

/** One client's market: a sheet per form, a row per store, a column per question; the head and the stores stay in view. */
export async function workbookXlsx(book: Workbook): Promise<Uint8Array<ArrayBuffer>> {
  const sheets = book.forms.map((form, n) => ({
    sheet: sheetName(form.name, n),
    stickyRowsCount: 1,
    stickyColumnsCount: 2,
    columns: [
      { width: 24 },
      { width: 28 },
      { width: 18 },
      { width: 24 },
      ...form.questions.map(() => ({ width: 28 })),
    ],
    data: [
      ['Project ID', 'Store', 'City', 'Submission', ...form.questions].map((h) => ({
        ...bold(h),
        wrap: true,
      })),
      ...form.stores.map((s) =>
        [
          s.projectId,
          s.store,
          s.city,
          s.revision === null ? 'Not submitted' : `R${String(s.revision)}, ${(s.at ?? '').slice(0, 10)}`,
          ...s.answers,
        ].map(text),
      ),
    ],
  }));
  const empty = { sheet: 'Forms', data: [[text('No form is open for this market.')]] };
  return new Uint8Array(await writeExcelFile(sheets.length > 0 ? sheets : [empty]).toBuffer());
}

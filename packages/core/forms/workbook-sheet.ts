// forms — the shape of a market's workbook (MI-6), shared by the file OCS writes and the one it reads back.
/** The columns before the questions, in this order. */
export const WORKBOOK_COLUMNS = ['Project ID', 'Store', 'City', 'Submission'] as const;

/** Excel takes at most 31 characters in a sheet's name, none of these, and no name twice (hence the number). */
const clean = (name: string) =>
  Array.from(name)
    .filter((c) => !'\\/?*[]:'.includes(c))
    .join('');
export const sheetName = (form: string, n: number) => `${String(n + 1)} ${clean(form)}`.slice(0, 31).trim();
/** Whether a sheet with this name holds this form; the name may have been cut. */
export const isSheetOf = (sheet: string, form: string) => {
  const name = sheet.replace(/^\d+ /, '').trim();
  return name !== '' && clean(form).startsWith(name);
};

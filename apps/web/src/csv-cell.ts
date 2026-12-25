// One CSV field (RFC 4180: quoted, quotes doubled). Security review (25 Dec): a value that starts like a formula
// (= + - @, or a tab or line break before one) gets an apostrophe, so Excel shows it instead of running it — store names
// and the market's answers end up in these files. The same rule as the API's tracker export (programme-tracker-csv.ts).
const FORMULA_START = ['=', '+', '-', '@', '\t', '\r'];

export const csvCell = (value: string): string => {
  const safe = value !== '' && FORMULA_START.includes(value.charAt(0)) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
};

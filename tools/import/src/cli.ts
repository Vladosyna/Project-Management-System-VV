// pnpm import:ledger <file.xlsx> [--json] — E10 dry run of the project ledger (D-34 C7). It reads the workbook, scrubs
// credentials and prints what would be created; it writes nothing. Matching against OCS clients and stores comes
// through the API once the deployment exists; offline every project shows as unmatched, which still proves parsing,
// scrubbing and the record mapping. Never commit the source file or the report: they hold real client data.
import { parseLedger } from './ledger.ts';
import { dryRun } from './dry-run.ts';
import { readWorkbook } from './read-xlsx.ts';

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error('usage: pnpm import:ledger <file.xlsx> [--json]');
  process.exit(2);
}
const ledger = parseLedger(await readWorkbook(file));
const report = dryRun(ledger, [], []);
if (flag === '--json')
  console.log(
    JSON.stringify(
      { ...report, ignoredSheets: ledger.ignoredSheets, credentials: ledger.credentials },
      null,
      2,
    ),
  );
else {
  console.log(JSON.stringify(report.totals));
  console.log(`ignored sheets: ${ledger.ignoredSheets.join(', ') || '—'}`);
  for (const c of ledger.credentials)
    console.log(`credential removed: ${c.sheet} row ${String(c.row)} ${c.column}`);
}

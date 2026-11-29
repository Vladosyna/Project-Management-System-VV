// E10 AC1 (D-34 C7): the dry run on a synthetic ledger (Client A): client and store matched, money rows mapped to their
// OCS target or reported as a gap. Nothing is written. Anonymised data only.
import { describe, expect, it } from 'vitest';
import { dryRun, parseLedger, type Sheet } from '../index.ts';

const workbook: Sheet[] = [
  {
    name: 'clienta sites',
    rows: [
      ['Site / unit', 'Market', 'Ev.'],
      ['Site 001 (CLIENTA-ES-MAD-001)', 'Spain', 'C'],
      ['Fleet RFP', 'Global', 'N'],
    ],
  },
  {
    name: 'clienta money',
    rows: [
      ['Kind', 'Ref', 'Amount', 'Ccy'],
      ['customer PO', 'PO-1', 1200, 'EUR'],
      ['quote to client', 'Q-1', 5000, 'EUR'],
      ['NOT IN KB', 'Client A amounts', null, 'EUR'],
      ['licence', 'annual', null, 'USD'],
    ],
  },
];

describe('ledger dry run — E10 AC1', () => {
  const ledger = parseLedger(workbook);

  it('matches the client and the store; money rows get their OCS target or a gap', () => {
    const report = dryRun(
      ledger,
      [{ id: 'c1', shortCode: 'CLIENTA', name: 'Client A' }],
      [{ id: 's1', clientId: 'c1', projectId: 'CLIENTA-ES-MAD-001', name: 'Site 001' }],
    );
    const p = report.projects[0];
    expect(p?.client?.shortCode).toBe('CLIENTA');
    expect(p?.sites.map((s) => s.becomes)).toEqual(['feed_comment', 'pm_action']);
    expect(p?.money.map((m) => [m.becomes, m.writable])).toEqual([
      ['commercial.client_po', true],
      ['quotations.client_quote', false],
      ['skipped_no_data', false],
      ['no_target', false],
    ]);
    expect(report.totals).toMatchObject({
      clientsMatched: 1,
      sitesMatched: 1,
      proposals: 1,
      laterTargets: 1,
      skipped: 1,
      noTarget: 1,
      credentialsRemoved: 0,
    });
  });

  it('an unknown client matches nothing, so every row goes to the PM', () => {
    const report = dryRun(ledger, [], []);
    expect(report.totals).toMatchObject({ clientsMatched: 0, sitesMatched: 0 });
    expect(report.projects[0]?.sites.every((s) => s.becomes === 'pm_action')).toBe(true);
  });
});

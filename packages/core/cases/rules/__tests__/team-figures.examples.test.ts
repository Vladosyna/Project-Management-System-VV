// case-rules "Metrics" — examples. The week is Mon 7 – Sun 13 Dec 2026 in Shanghai.
import { expect, it } from 'vitest';
import { caseFigures, median, teamFigures, type FigureItem } from '../team-figures.ts';

const at = (day: string) => new Date(`${day}T10:00:00+08:00`);
const week = { from: new Date('2026-12-07T00:00:00+08:00'), to: new Date('2026-12-14T00:00:00+08:00') };
const item = (created: string, etas: [string, string][], done?: string): FigureItem => ({
  team: 'ALG',
  createdAt: at(created),
  etas: etas.map(([eta, set]) => ({ eta, setAt: at(set) })),
  doneAt: done ? at(done) : null,
});

it('median: none, odd, even', () => {
  expect([median([]), median([3, 1, 2]), median([4, 1])]).toEqual([null, 2, 2.5]);
});

it('ETA: working days to the first one, late after 2; only a later date is a slip', () => {
  const f = teamFigures(
    [
      item('2026-12-04', [['2026-12-11', '2026-12-07']]), // Friday → Monday: 1 working day
      item('2026-12-02', [['2026-12-18', '2026-12-09']]), // 5 working days
      item('2026-12-08', []),
      item('2026-11-20', [
        ['2026-12-01', '2026-11-20'],
        ['2026-12-10', '2026-12-08'],
        ['2026-12-09', '2026-12-08'],
      ]),
    ],
    week,
  );
  expect(f).toMatchObject({ added: 1, etaSet: 2, daysToEta: 3, etaLate: 1, slips: 1, done: 0 });
});

it('on time means by the first date given; an item without an ETA is done but not counted there', () => {
  const f = teamFigures(
    [
      item('2026-12-01', [['2026-12-09', '2026-12-01']], '2026-12-09'),
      item(
        '2026-12-01',
        [
          ['2026-12-04', '2026-12-01'],
          ['2026-12-10', '2026-12-04'],
        ],
        '2026-12-10',
      ),
      item('2026-12-07', [], '2026-12-08'),
      item('2026-11-02', [['2026-11-09', '2026-11-02']], '2026-11-09'), // another week
    ],
    week,
  );
  expect(f).toMatchObject({ done: 3, donePromised: 2, onTime: 1, slips: 0 });
});

it('cases: complete at opening, days to the first answer, reopened', () => {
  const f = caseFigures(
    [
      { createdAt: at('2026-12-07'), answeredAt: at('2026-12-08'), complete: true },
      { createdAt: at('2026-12-09'), answeredAt: null, complete: false },
      { createdAt: at('2026-12-01'), answeredAt: at('2026-12-02'), complete: true },
    ],
    [
      { from: 'verifying', to: 'resolved' },
      { from: 'resolved', to: 'in_progress' },
    ],
    week,
  );
  expect(f).toEqual({ opened: 2, complete: 1, answered: 1, daysToAnswer: 1, resolved: 1, reopened: 1 });
});

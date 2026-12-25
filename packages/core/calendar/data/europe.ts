// Nationwide public holidays that follow a fixed pattern: days of the year, and days counted from Easter Sunday
// (1 = Easter Monday, 39 = Ascension, 50 = Whit Monday, 60 = Corpus Christi). Regional and company holidays are left out.
// A country whose holidays move to a weekday (GB) is computed in calendars.ts.
export interface FixedPattern {
  /** [month, day] or [month, day, first year it applies]. */
  readonly days: readonly (readonly [number, number, number?])[];
  readonly fromEaster: readonly number[];
  /** Counted from Orthodox Easter instead. */
  readonly orthodox?: true;
  /** Of `days`: on a weekend, the next Monday is a holiday too. */
  readonly moved?: readonly (readonly [number, number])[];
}

export const EUROPE = {
  AT: {
    days: [
      [1, 1],
      [1, 6],
      [5, 1],
      [8, 15],
      [10, 26],
      [11, 1],
      [12, 8],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [1, 39, 50, 60],
  },
  BE: {
    days: [
      [1, 1],
      [5, 1],
      [7, 21],
      [8, 15],
      [11, 1],
      [11, 11],
      [12, 25],
    ],
    fromEaster: [1, 39, 50],
  },
  EE: {
    days: [
      [1, 1],
      [2, 24],
      [5, 1],
      [6, 23],
      [6, 24],
      [8, 20],
      [12, 24],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [-2],
  },
  FR: {
    days: [
      [1, 1],
      [5, 1],
      [5, 8],
      [7, 14],
      [8, 15],
      [11, 1],
      [11, 11],
      [12, 25],
    ],
    fromEaster: [1, 39, 50],
  },
  GR: {
    // Clean Monday, Good Friday, Easter Monday and Whit Monday of the Orthodox calendar.
    days: [
      [1, 1],
      [1, 6],
      [3, 25],
      [5, 1],
      [8, 15],
      [10, 28],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [-48, -2, 1, 50],
    orthodox: true,
  },
  LT: {
    days: [
      [1, 1],
      [2, 16],
      [3, 11],
      [5, 1],
      [6, 24],
      [7, 6],
      [8, 15],
      [11, 1],
      [11, 2],
      [12, 24],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [1],
  },
  LV: {
    days: [
      [1, 1],
      [5, 1],
      [5, 4],
      [6, 23],
      [6, 24],
      [11, 18],
      [12, 24],
      [12, 25],
      [12, 26],
      [12, 31],
    ],
    fromEaster: [-2, 1],
    moved: [
      [5, 4],
      [11, 18],
    ],
  },
  IT: {
    // San Francesco (4 Oct) is a national holiday again from 2026.
    days: [
      [1, 1],
      [1, 6],
      [4, 25],
      [5, 1],
      [6, 2],
      [8, 15],
      [10, 4, 2026],
      [11, 1],
      [12, 8],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [1],
  },
  MT: {
    days: [
      [1, 1],
      [2, 10],
      [3, 19],
      [3, 31],
      [5, 1],
      [6, 7],
      [6, 29],
      [8, 15],
      [9, 8],
      [9, 21],
      [12, 8],
      [12, 13],
      [12, 25],
    ],
    fromEaster: [-2],
  },
  NL: {
    // King's Day falls on 26 April when the 27th is a Sunday; both cases leave the working days right.
    days: [
      [1, 1],
      [4, 27],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [1, 39, 50],
  },
  PL: {
    // Christmas Eve is a day off from 2025.
    days: [
      [1, 1],
      [1, 6],
      [5, 1],
      [5, 3],
      [8, 15],
      [11, 1],
      [11, 11],
      [12, 24, 2025],
      [12, 25],
      [12, 26],
    ],
    fromEaster: [1, 60],
  },
} as const satisfies Record<string, FixedPattern>;

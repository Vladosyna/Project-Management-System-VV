// Installations by market and day (D-69), ported from the design system: who works where, what is confirmed, where two
// stores meet. The bar covers the installation day only; the name stands beside it, on the left at the end of the board.
import { useI18n } from '../i18n-context.tsx';
import type { StatusTone } from './basics.tsx';

export interface BoardJob {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  /** Index of the day on the board. */
  readonly day: number;
  readonly tone: Extract<StatusTone, 'ok' | 'progress' | 'risk' | 'breach'>;
}
export interface BoardDay {
  readonly label: string;
  /** On a Monday: the date with its month. */
  readonly week?: string;
  readonly off?: boolean;
}
/** Days a job takes up on its line: the bar and the room for its name. */
const ROOM = 4;

/** Puts jobs that would cover each other on separate lines. */
export function boardLanes(
  jobs: readonly BoardJob[],
  days: number,
): { job: BoardJob; lane: number; from: number; before: boolean }[] {
  const ends: number[] = [];
  return [...jobs]
    .sort((a, b) => a.day - b.day || a.name.localeCompare(b.name))
    .map((job) => {
      const before = job.day + ROOM > days;
      const from = before ? Math.max(0, job.day - ROOM + 1) : job.day;
      const free = ends.findIndex((end) => end <= from);
      const lane = free === -1 ? ends.length : free;
      ends[lane] = before ? job.day + 1 : job.day + ROOM;
      return { job, lane, from, before };
    });
}

export function WeekBoard(props: {
  label: string;
  days: readonly BoardDay[];
  today?: number;
  rows: readonly {
    readonly key: string;
    readonly market: string;
    readonly crew: string;
    readonly jobs: readonly BoardJob[];
    /** Days on which this market does not work, as indexes of the board. */
    readonly holidays?: readonly number[];
  }[];
  onOpen: (id: string) => void;
}) {
  const { t } = useI18n();
  const n = props.days.length;
  const cols = { gridTemplateColumns: `168px repeat(${String(n)}, minmax(30px, 1fr))` };
  const mark = (d: BoardDay, i: number) => `${d.off ? ' is-off' : ''}${props.today === i ? ' is-today' : ''}`;
  return (
    <div className="ocs-week" role="region" aria-label={props.label} tabIndex={0}>
      <div className="ocs-week__head" style={cols} aria-hidden="true">
        <span className="ui-label">{t('week.market')}</span>
        {props.days.map((d, i) => (
          <span key={i} className={`ocs-week__day ui-caption${mark(d, i)}`}>
            {d.week ? <b className="ui-label">{d.week}</b> : null}
            {d.label}
          </span>
        ))}
      </div>
      {props.rows.map((r) => {
        const placed = boardLanes(r.jobs, n);
        const lanes = Math.max(1, ...placed.map((p) => p.lane + 1));
        return (
          <div
            key={r.key}
            className="ocs-week__row"
            role="group"
            aria-label={r.market}
            style={{ ...cols, gridTemplateRows: `repeat(${String(lanes)}, auto)` }}
          >
            <div className="ocs-week__market">
              <strong className="ui-table">{r.market}</strong>
              <span className="ui-caption ocs-muted">{r.crew}</span>
            </div>
            {props.days.map((d, i) => (
              <span
                key={i}
                aria-hidden="true"
                className={`ocs-week__cell${mark(d, i)}${r.holidays?.includes(i) ? ' is-holiday' : ''}`}
                style={{ gridColumn: i + 2 }}
              />
            ))}
            {placed.map(({ job, lane, from, before }) => (
              <button
                key={job.id}
                type="button"
                className={`ocs-week__job ocs-week__job--${job.tone}${before ? ' is-before' : ''}`}
                style={{
                  gridRow: lane + 1,
                  gridColumn: `${String(from + 2)} / span ${String(before ? job.day - from + 1 : ROOM)}`,
                }}
                onClick={() => {
                  props.onOpen(job.id);
                }}
              >
                <span
                  className="ocs-week__bar"
                  aria-hidden="true"
                  style={{ flexBasis: `${String(100 / (before ? job.day - from + 1 : ROOM))}%` }}
                />
                <span className="ocs-week__text">
                  <span className="ui-label">{job.name}</span> <span className="ui-caption">{job.note}</span>
                </span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}

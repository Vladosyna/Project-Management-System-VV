// The list of a screen (D-69): compact rows, sort by a click on the head, groups that fold, a chosen set with what can be
// done to it. On a phone each row becomes a small card. Ported from the design system; the caller renders the cells.
import { useState, type ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';
import { Button } from './basics.tsx';
import { canFilter, FilterButton, FilterMenu, filterRows, valuesOf, type Chosen } from './column-filter.tsx';
import { Icon } from './icon.tsx';

export interface Column<R> {
  readonly key: string;
  readonly label: string;
  readonly render: (row: R) => ReactNode;
  readonly sortValue?: (row: R) => string | number;
  readonly align?: 'end';
  /** On a phone: the head of the card, left out, or shown without its label beside the others of its kind (`bare`). */
  readonly phone?: 'title' | 'hide' | 'bare';
  /** Long text ends in dots instead of widening the table; the whole of it shows on hover. `wide`: a name, shown whole
   *  over two lines and with more room on a wide screen. */
  readonly clip?: true | 'wide';
  /** Text that must be read whole, or several buttons, goes on over more lines. */
  readonly wrap?: true;
  /** What the filter in the head reads. Not needed when the cell renders its text itself; `false`: no filter. */
  readonly filter?: ((row: R) => string) | false;
  /** Left out when the window is narrow: 3 below 1600px, 2 below 1440px. A phone shows every column. */
  readonly priority?: 2 | 3;
}
interface Sort {
  readonly key: string;
  readonly dir: 'asc' | 'desc';
}

const cellClass = <R,>(c: Column<R>) =>
  [
    c.align === 'end' ? 'ocs-end' : '',
    c.clip ? 'ocs-clip' : '',
    c.clip === 'wide' ? 'ocs-clip--wide' : '',
    c.wrap ? 'ocs-wrap' : '',
    c.priority ? `ocs-priority-${String(c.priority)}` : '',
  ]
    .filter(Boolean)
    .join(' ') || undefined;

export function DataTable<R>(props: {
  caption: string;
  columns: readonly Column<R>[];
  rows: readonly R[];
  rowId: (row: R) => string;
  /** How a row is named to a screen reader on its checkbox. */
  rowLabel?: (row: R) => string;
  groupOf?: (row: R) => string;
  groupLabel?: (group: string) => string;
  groupNote?: (rows: readonly R[]) => ReactNode;
  /** With it every row has a checkbox; it renders what can be done to the chosen rows. */
  batch?: (ids: readonly string[], clear: () => void) => ReactNode;
  currentId?: string | undefined;
  onOpen?: (row: R) => void;
  sort?: Sort;
}) {
  const { t } = useI18n();
  const [sort, setSort] = useState<Sort | null>(props.sort ?? null);
  const [picked, setPicked] = useState<readonly string[]>([]);
  const [closed, setClosed] = useState<readonly string[]>([]);
  const [filters, setFilters] = useState<Chosen>({});
  const [filterOpen, setFilterOpen] = useState<{ readonly key: string; readonly at: HTMLElement } | null>(
    null,
  );
  const list = filterRows(props.rows, props.columns, filters);
  const filtering = props.columns.find((c) => c.key === filterOpen?.key);
  const filtered = props.columns.some((c) => (filters[c.key] ?? []).length > 0);
  const by = props.columns.find((c) => c.key === sort?.key)?.sortValue;
  const sorted =
    by && sort
      ? [...list].sort((a, b) => {
          const [x, y] = [by(a), by(b)];
          return (x < y ? -1 : x > y ? 1 : 0) * (sort.dir === 'asc' ? 1 : -1);
        })
      : list;
  const groups = props.groupOf ? [...new Set(list.map(props.groupOf))].sort() : [''];
  const all = list.map(props.rowId);
  // A filter may take a chosen row off the screen: only what is shown stays chosen.
  const chosen = picked.filter((id) => all.includes(id));
  const span = props.columns.length + (props.batch ? 1 : 0);
  const flip = (list: readonly string[], x: string) =>
    list.includes(x) ? list.filter((y) => y !== x) : [...list, x];
  const head = (c: Column<R>) => (
    <button
      type="button"
      className="ocs-table__sort ui-label"
      onClick={() => {
        setSort({ key: c.key, dir: sort?.key === c.key && sort.dir === 'asc' ? 'desc' : 'asc' });
      }}
    >
      {c.label}
      <span className={`ocs-table__arrow${sort?.key === c.key ? ` is-${sort.dir}` : ''}`}>
        <Icon name="down" size={12} />
      </span>
    </button>
  );
  const row = (r: R) => {
    const id = props.rowId(r);
    const current = props.currentId === id;
    return (
      <tr
        key={id}
        className={chosen.includes(id) ? 'is-selected' : current ? 'is-current' : undefined}
        aria-current={current ? 'true' : undefined}
        data-open={props.onOpen ? '' : undefined}
        onClick={(e) => {
          // A link, a button or a checkbox in the row does its own thing.
          if (!(e.target as HTMLElement).closest('a,button,input,select,label')) props.onOpen?.(r);
        }}
      >
        {props.batch ? (
          <td className="ocs-table__check">
            <input
              type="checkbox"
              aria-label={t('table.select', { name: props.rowLabel?.(r) ?? id })}
              checked={chosen.includes(id)}
              onChange={() => {
                setPicked(flip(chosen, id));
              }}
            />
          </td>
        ) : null}
        {props.columns.map((c) => (
          <td
            key={c.key}
            data-label={c.label}
            data-phone={c.phone}
            className={cellClass(c)}
            onMouseEnter={
              c.clip
                ? (e) => {
                    e.currentTarget.title = e.currentTarget.textContent;
                  }
                : undefined
            }
          >
            {c.render(r)}
          </td>
        ))}
      </tr>
    );
  };
  return (
    <div className="ocs-table-wrap">
      {filtered ? (
        <div className="ocs-colfilter__bar ui-table" role="status">
          {t('table.shown', { shown: String(list.length), all: String(props.rows.length) })}
          <Button
            size="sm"
            variant="quiet"
            onClick={() => {
              setFilters({});
              setFilterOpen(null);
            }}
          >
            {t('table.clearFilters')}
          </Button>
        </div>
      ) : null}
      {filtering && filterOpen ? (
        <FilterMenu
          key={filtering.key}
          label={filtering.label}
          at={filterOpen.at}
          values={valuesOf(props.rows, props.columns, filters, filtering)}
          chosen={filters[filtering.key] ?? []}
          onChange={(values) => {
            setFilters({ ...filters, [filtering.key]: values });
          }}
          onClose={() => {
            setFilterOpen(null);
          }}
        />
      ) : null}
      <div className="ocs-table-scroll">
        <table className="ocs-table ui-table">
          <caption className="ocs-visually-hidden">{props.caption}</caption>
          <thead>
            <tr>
              {props.batch ? (
                <th scope="col" className="ocs-table__check">
                  <input
                    type="checkbox"
                    aria-label={t('table.selectAll')}
                    checked={chosen.length > 0 && chosen.length === all.length}
                    ref={(el) => {
                      if (el) el.indeterminate = chosen.length > 0 && chosen.length < all.length;
                    }}
                    onChange={() => {
                      setPicked(chosen.length === all.length ? [] : all);
                    }}
                  />
                </th>
              ) : null}
              {props.columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cellClass(c)}
                  aria-sort={
                    sort?.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined
                  }
                >
                  {c.sortValue ? head(c) : c.label}
                  {canFilter(props.rows, c) ? (
                    <FilterButton
                      label={c.label}
                      active={(filters[c.key] ?? []).length > 0}
                      open={filterOpen?.key === c.key}
                      onOpen={(at) => {
                        setFilterOpen(filterOpen?.key === c.key ? null : { key: c.key, at });
                      }}
                    />
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          {groups.map((g) => {
            const rows = props.groupOf ? sorted.filter((r) => props.groupOf?.(r) === g) : sorted;
            const open = !closed.includes(g);
            return (
              <tbody key={g}>
                {props.groupOf ? (
                  <tr className="ocs-table__group">
                    <th scope="rowgroup" colSpan={span}>
                      <button
                        type="button"
                        className="ui-label"
                        aria-expanded={open}
                        onClick={() => {
                          setClosed(flip(closed, g));
                        }}
                      >
                        <span className={`ocs-turn${open ? ' is-open' : ''}`}>
                          <Icon name="chevron" size={12} />
                        </span>
                        {props.groupLabel?.(g) ?? g}{' '}
                        <span className="ocs-muted ocs-table__groupnote">
                          {props.groupNote?.(rows) ?? rows.length}
                        </span>
                      </button>
                    </th>
                  </tr>
                ) : null}
                {open ? rows.map(row) : null}
              </tbody>
            );
          })}
        </table>
      </div>
      {chosen.length > 0 && props.batch ? (
        <div className="ocs-batch ui-table" role="region" aria-label={t('table.selected')}>
          <strong>{t('table.count', { count: String(chosen.length) })}</strong>
          {props.batch(chosen, () => {
            setPicked([]);
          })}
          <Button
            size="sm"
            variant="quiet"
            onClick={() => {
              setPicked([]);
            }}
          >
            {t('table.cancel')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// Filter by the values of a column, in its head: the values with their numbers, a search when they are many. The rows left
// are those that fit every column. On a phone a list has no heads: there the filters above it do this.
import { isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n-context.tsx';
import { Button } from './basics.tsx';
import type { Column } from './data-table.tsx';
import { Icon } from './icon.tsx';

/** What a cell says, read from what it renders; null when a component draws it and only `filter` can tell. */
export function textOf(node: ReactNode): string | null {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    const parts = (node as ReactNode[]).map(textOf);
    return parts.includes(null) ? null : parts.join('');
  }
  if (!isValidElement<{ children?: ReactNode }>(node)) return null;
  if (node.props.children === undefined) return typeof node.type === 'string' ? '' : null;
  return textOf(node.props.children);
}
const EMPTY = '—';
export function cellText<R>(column: Column<R>, row: R): string | null {
  if (column.filter === false || column.label === '') return null;
  const text = column.filter ? column.filter(row) : textOf(column.render(row));
  return text === null ? null : text.trim() || EMPTY;
}

/** The chosen values by column; a column without any lets every row through. */
export type Chosen = Readonly<Record<string, readonly string[]>>;
export function filterRows<R>(
  rows: readonly R[],
  columns: readonly Column<R>[],
  chosen: Chosen,
): readonly R[] {
  const active = columns.filter((c) => (chosen[c.key] ?? []).length > 0);
  if (active.length === 0) return rows;
  return rows.filter((r) => active.every((c) => chosen[c.key]?.includes(cellText(c, r) ?? '')));
}
/** The values of a column among the rows the other columns let through, in the order the column sorts. */
export function valuesOf<R>(
  rows: readonly R[],
  columns: readonly Column<R>[],
  chosen: Chosen,
  column: Column<R>,
): { value: string; count: number }[] {
  const found = new Map<string, { value: string; count: number; by: string | number }>();
  for (const r of filterRows(rows, columns, { ...chosen, [column.key]: [] })) {
    const value = cellText(column, r) ?? '';
    const known = found.get(value);
    if (known) known.count += 1;
    else found.set(value, { value, count: 1, by: column.sortValue?.(r) ?? value });
  }
  const order = (a: string | number, b: string | number) =>
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), undefined, { numeric: true });
  return [...found.values()].sort((a, b) => order(a.by, b.by)).map(({ value, count }) => ({ value, count }));
}
/** A filter helps when every cell can be read and they differ. */
export function canFilter<R>(rows: readonly R[], column: Column<R>): boolean {
  const seen = new Set<string>();
  for (const r of rows) {
    const text = cellText(column, r);
    if (text === null) return false;
    seen.add(text);
  }
  return seen.size > 1;
}

/** More values than this: a search above them. */
const SEARCH_FROM = 9;
const WIDTH = 264;

export function FilterButton(props: {
  label: string;
  active: boolean;
  open: boolean;
  onOpen: (at: HTMLElement) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`ocs-colfilter__button${props.active ? ' is-active' : ''}`}
      aria-haspopup="dialog"
      aria-expanded={props.open}
      onClick={(e) => {
        props.onOpen(e.currentTarget);
      }}
    >
      <Icon name="filter" size={12} />
      <span className="ocs-visually-hidden">{t('table.filter', { name: props.label })}</span>
    </button>
  );
}

export function FilterMenu(props: {
  label: string;
  /** The button in the head: the list stays under it when the table moves. */
  at: HTMLElement;
  values: readonly { value: string; count: number }[];
  chosen: readonly string[];
  onChange: (values: readonly string[]) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  const [find, setFind] = useState('');
  const close = useRef(props.onClose);
  useEffect(() => {
    close.current = props.onClose;
  });
  const { at: opener } = props;
  useLayoutEffect(() => {
    const at = opener.getBoundingClientRect();
    const left = Math.max(8, Math.min(at.left, document.documentElement.clientWidth - WIDTH - 8));
    Object.assign(box.current?.style ?? {}, { top: `${String(at.bottom + 4)}px`, left: `${String(left)}px` });
  });
  useEffect(() => {
    box.current?.querySelector('input')?.focus({ preventScroll: true });
    const away = (e: Event) => {
      const at = e.target;
      // The button in the head closes the list itself.
      if (at instanceof Node && (box.current?.contains(at) || opener.contains(at))) return;
      close.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close.current();
      opener.focus();
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', key);
    };
  }, [opener]);
  const shown = props.values.filter((v) => v.value.toLowerCase().includes(find.trim().toLowerCase()));
  return (
    <div
      ref={box}
      role="dialog"
      aria-label={t('table.filter', { name: props.label })}
      className="ocs-colfilter ui-table"
      style={{
        width: WIDTH,
      }}
    >
      {props.values.length >= SEARCH_FROM ? (
        <input
          type="search"
          aria-label={t('table.findValue')}
          placeholder={t('table.findValue')}
          value={find}
          onChange={(e) => {
            setFind(e.currentTarget.value);
          }}
        />
      ) : null}
      <div className="ocs-colfilter__values">
        {shown.map(({ value, count }) => (
          <label key={value} title={value}>
            <input
              type="checkbox"
              checked={props.chosen.includes(value)}
              onChange={(e) => {
                const rest = props.chosen.filter((v) => v !== value);
                props.onChange(e.currentTarget.checked ? [...rest, value] : rest);
              }}
            />
            <span>{value}</span>
            <span className="ocs-muted">{count}</span>
          </label>
        ))}
      </div>
      <Button
        size="sm"
        variant="quiet"
        disabled={props.chosen.length === 0}
        onClick={() => {
          props.onChange([]);
        }}
      >
        {t('table.clearFilter')}
      </Button>
    </div>
  );
}

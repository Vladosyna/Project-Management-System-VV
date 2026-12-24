// The filter in the head of a list: what a cell says, which rows stay, and when a column offers no filter.
import { describe, expect, it } from 'vitest';
import { canFilter, filterRows, textOf, valuesOf } from '../components/column-filter.tsx';
import type { Column } from '../components/data-table.tsx';

interface Row {
  readonly store: string;
  readonly status: string;
  readonly on: string | null;
}
const rows: Row[] = [
  { store: 'Store 10', status: 'open', on: '2026-12-02' },
  { store: 'Store 2', status: 'closed', on: null },
  { store: 'Store 2', status: 'open', on: '2026-11-25' },
];
const Drawn = (props: { on: string | null }) => <b>{props.on}</b>;
const store: Column<Row> = { key: 'store', label: 'Store', render: (r) => <a href="/">{r.store}</a> };
const status: Column<Row> = { key: 'status', label: 'Status', render: (r) => r.status };
const drawn: Column<Row> = { key: 'on', label: 'Day', render: (r) => <Drawn on={r.on} /> };
const columns = [store, status, drawn];

describe('column filter', () => {
  it('reads what a cell says, also inside links, and says when it cannot', () => {
    expect(
      textOf(
        <>
          <a href="/">{rows[1]?.store}</a> {3} {null}
        </>,
      ),
    ).toBe('Store 2 3 ');
    expect(textOf(<Drawn on="x" />)).toBeNull();
  });

  it('keeps the rows that fit every column', () => {
    expect(filterRows(rows, columns, {})).toEqual(rows);
    expect(filterRows(rows, columns, { store: ['Store 2'], status: ['open'] })).toEqual([rows[2]]);
    expect(filterRows(rows, columns, { status: ['open', 'closed'] })).toHaveLength(3);
  });

  it('offers the values the other columns leave, with their numbers, 2 before 10', () => {
    expect(valuesOf(rows, columns, {}, store)).toEqual([
      { value: 'Store 2', count: 2 },
      { value: 'Store 10', count: 1 },
    ]);
    // Its own choice does not hide the other values.
    expect(valuesOf(rows, columns, { store: ['Store 2'], status: ['closed'] }, store)).toEqual([
      { value: 'Store 2', count: 1 },
    ]);
  });

  it('is offered only where the cells can be read and differ', () => {
    expect(canFilter(rows, store)).toBe(true);
    expect(canFilter(rows, drawn)).toBe(false);
    const day = { ...drawn, filter: (r: Row) => r.on ?? '' };
    expect(canFilter(rows, day)).toBe(true);
    expect(valuesOf(rows, [day], {}, day).map((v) => v.value)).toContain('—');
    expect(canFilter(rows.slice(1), { ...status, filter: () => 'same' })).toBe(false);
    expect(canFilter(rows, { ...store, filter: false })).toBe(false);
  });
});

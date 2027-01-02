// The field names of raw platform rows, and for a mall's status and fields that speak of a calibration how often each value occurs (for
// smoke/platform-fields.ts). Dates are cut to the month; any other text longer than a code is only counted as "text".
const CALIBRATION = /^plazaStatus$|calib|correct|adjust|verif|accept|jiaozhun|biaoding/i;

function* walk(row: unknown, path = ''): Generator<readonly [string, unknown]> {
  if (Array.isArray(row)) for (const item of row) yield* walk(item, `${path}[]`);
  else if (row !== null && typeof row === 'object')
    for (const [key, value] of Object.entries(row)) yield* walk(value, path ? `${path}.${key}` : key);
  else yield [path, row];
}

function shown(value: unknown): string {
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return String(value);
  if (typeof value !== 'string') return typeof value;
  if (/^\d{4}-\d{2}/.test(value)) return `date ${value.slice(0, 7)}`;
  return value === '' ? 'empty' : value.length <= 2 ? value : 'text';
}

export function fieldsOf(rows: readonly unknown[]) {
  const values = new Map<string, Map<string, number>>();
  for (const row of rows)
    for (const [path, value] of walk(row)) {
      const counts = values.get(path) ?? new Map<string, number>();
      counts.set(shown(value), (counts.get(shown(value)) ?? 0) + 1);
      values.set(path, counts);
    }
  const names = [...values.keys()].sort();
  return {
    names,
    calibration: names
      .filter((name) => CALIBRATION.test(name))
      .map(
        (name) =>
          `${name}: ${[...(values.get(name) ?? [])].map(([v, n]) => `${v} ×${String(n)}`).join(', ')}`,
      ),
  };
}

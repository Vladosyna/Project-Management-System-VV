// R49: confirming a stated value writes it where OCS has none, and leaves it waiting when the write is refused.
import { afterEach, expect, it, vi } from 'vitest';
import { confirmStated, NO_MODEL, openTypes, type Confirmed } from '../stated-value.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Answers each request; returns what was written, in order. */
function server(used: string | null, refuse?: string) {
  const sent: [string, unknown][] = [];
  vi.stubGlobal('fetch', (path: string, init?: RequestInit) => {
    if (!init?.method)
      return Promise.resolve(
        Response.json([
          { fact: 'sensor_count', used },
          { fact: 'installation_date', used },
        ]),
      );
    const last = path.split('/').at(-1) ?? '';
    sent.push([last, JSON.parse(init.body as string)]);
    return Promise.resolve(Response.json({}, { status: last === refuse ? 422 : 200 }));
  });
  return sent;
}
const date: Confirmed = {
  ...{ fact: 'installation_date', value: '2026-01-13', reason: 'Seen' },
  source: 'List',
};
const sensors: Confirmed = { ...date, fact: 'sensor_count', value: '3', picks: { '': 'G6-W' } };
const settled = (c: { fact: string; value: string }) => [
  'settle',
  { fact: c.fact, value: c.value, reason: 'Seen' },
];

it('writes the date or the plan first, then settles', async () => {
  const sent = server(null);
  expect(await confirmStated('s', date)).toBe('ok');
  expect(await confirmStated('s', sensors)).toBe('ok');
  expect(sent).toEqual([
    ['installation', { date: '2026-01-13' }],
    settled(date),
    ['proposal', { proposalRef: 'List', items: [{ code: 'G6-W', count: 3 }] }],
    settled(sensors),
  ]);
});

it('only settles when the model is not known, or when OCS has a value by now', async () => {
  const none = server(null);
  await confirmStated('s', { ...sensors, picks: { '': NO_MODEL } });
  expect(none).toEqual([settled(sensors)]);
  const filled = server('2026-01-10');
  await confirmStated('s', date);
  expect(filled).toEqual([settled(date)]);
});

it('a refused write leaves the value waiting; the store page settles it all the same', async () => {
  const sent = server(null, 'installation');
  expect(await confirmStated('s', date)).toBe('notWritten');
  expect(sent.map(([p]) => p)).toEqual(['installation']);
  expect(await confirmStated('s', { ...date, settleAnyway: true })).toBe('ok');
  expect(sent.at(-1)).toEqual(settled(date));
});

it('D-103: the types a source names become the plan; only a missing colour or model is asked', async () => {
  const stated = [
    { type: 'G6-W', count: 2 },
    { type: 'G6', count: 1 },
    { type: 'G6S-B', count: 1 },
  ];
  expect([openTypes(stated), openTypes(stated.slice(0, 1)), openTypes(null)]).toEqual([['G6'], [], ['']]);
  const sent = server(null);
  await confirmStated('s', { ...sensors, value: '4', sensors: stated, picks: { G6: 'G6-W' } });
  const items = [
    { code: 'G6-W', count: 3 },
    { code: 'G6S-B', count: 1 },
  ];
  expect(sent[0]).toEqual(['proposal', { proposalRef: 'List', items }]);
});

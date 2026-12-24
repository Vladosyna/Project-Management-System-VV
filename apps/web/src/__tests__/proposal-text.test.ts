// UX audit (22 Dec), items 1 and 2: no id or JSON on a proposal; an error is never an empty list. Invented data only.
import { describe, expect, it } from 'vitest';
import { loadPart } from '../load-part.ts';
import { bySource, inWords, proposalTitle, proposalLines } from '../proposal-text.ts';

const PERSON = '01a20000-0000-4000-8000-000000000001';
const names = new Map([[PERSON, 'Person 01']]);

describe('proposalLines', () => {
  it('shows names and words, not ids or JSON', () => {
    const lines = proposalLines(
      {
        siteId: '01a20000-0000-4000-8000-000000000002',
        title: 'Ask for the drawing',
        owner: { userId: PERSON },
        items: [
          { code: 'G6-W', count: 4 },
          { code: 'CBOX', count: 1 },
        ],
        partnerId: '01a20000-0000-4000-8000-000000000003',
        source: { kind: 'manual', ref: 'Message 0001' },
      },
      names,
      'unknown record',
    );
    expect(lines).toEqual([
      { key: 'title', value: 'Ask for the drawing' },
      { key: 'owner', value: 'Person 01' },
      { key: 'items', value: '4 × G6-W, 1 × CBOX' },
      { key: 'partnerId', value: 'unknown record' },
    ]);
  });
});

it('a step and a status are shown in words, a gate of a template by its key', () => {
  const t = (key: string) => `<${key}>`;
  expect(inWords('org.site.setStatus', { status: 'on_hold' }, t)).toEqual({
    status: '<site.status.on_hold>',
  });
  const held = inWords('org.site.setStatus', { reason: 'The opening moved', status: 'on_hold' }, t);
  expect(proposalTitle(held, new Map(), 'unknown')).toBe('<site.status.on_hold>');
  expect(inWords('lifecycle.step.record', { step: 'g1' }, t)).toEqual({ step: 'g1' });
  expect(inWords('devices.device.register', { status: 'active' }, t)).toEqual({ status: 'active' });
});

describe('loadPart', () => {
  it('marks an error as failed, and leaves out what the role may not read', async () => {
    expect(await loadPart(Promise.resolve([1]), [])).toEqual({ value: [1], failed: false });
    expect(await loadPart(Promise.resolve(undefined), [])).toEqual({ value: [], failed: false });
    expect(await loadPart(Promise.reject(new Error('GET /api/x → 500')), [])).toEqual({
      value: [],
      failed: true,
    });
    expect(await loadPart(Promise.reject(new Error('GET /api/x → 403')), [])).toEqual({
      value: [],
      failed: false,
    });
  });
});

it('names a proposal by its title, else by its first readable line', () => {
  expect(proposalTitle({ siteId: 's', title: 'Order the ladder' }, new Map(), '?')).toBe('Order the ladder');
  expect(proposalTitle({ siteId: 's', items: [{ code: 'G6-W', count: 3 }] }, new Map(), '?')).toBe(
    '3 × G6-W',
  );
});

it('keeps the proposals of one source together, in the order they came', () => {
  const p = (id: string, ref: string) => ({ id, source: { kind: 'mail', ref } });
  const groups = bySource([p('1', 'a'), p('2', 'b'), p('3', 'a')]);
  expect(groups.map((g) => g.map((x) => x.id))).toEqual([['1', '3'], ['2']]);
});

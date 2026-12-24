import { afterEach, expect, it, vi } from 'vitest';
import { acceptForm } from './accept-suggestions.ts';

afterEach(() => vi.unstubAllGlobals());

it('accepts what was on the screen; not a later one, nor two for one question; a refusal does not stop the rest', async () => {
  const open = [
    ['1', 'city'],
    ['2', 'zip'],
    ['3', 'size'],
    ['4', 'size'],
    ['5', 'name'],
    ['6', 'street'],
  ].map(([id, field]) => ({ id, field }));
  const decided: string[] = [];
  vi.stubGlobal('fetch', (path: string, init?: { method?: string }) => {
    if (init?.method !== 'POST') return Promise.resolve(Response.json(open));
    const id = path.split('/').at(-2) ?? '';
    decided.push(id);
    return Promise.resolve(Response.json({}, { status: id === '1' ? 400 : 200 }));
  });
  // Left: 1 refused, 3 and 4 contradict each other. 6 came after the page was read.
  expect(await acceptForm('r', new Set(['1', '2', '3', '4', '5']))).toBe(3);
  expect(decided).toEqual(['1', '2', '5']);
});

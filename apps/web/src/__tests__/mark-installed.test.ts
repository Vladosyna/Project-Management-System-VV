// Installed on many stores: every store is tried, and the refused ones are named.
import { expect, it, vi } from 'vitest';
import { markInstalled } from '../mark-installed.ts';

it('goes on after a refusal or a lost connection and names those stores', async () => {
  const write = vi
    .fn()
    .mockResolvedValueOnce('ok')
    .mockResolvedValueOnce('rule')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce('ok');
  const stores = ['1', '2', '3', '4'].map((n) => ({ siteId: `s${n}`, projectId: `P-${n}` }));
  const proof = { doneOn: '2026-12-01', evidenceKind: 'email', evidence: 'Letter of 1 Dec' };
  expect(await markInstalled(stores, proof, write)).toEqual({ done: 2, refused: ['P-2', 'P-3'] });
  expect(write).toHaveBeenLastCalledWith('POST', 's4', 'steps', {
    ...proof,
    step: 'installed',
    withEarlier: true,
  });
});

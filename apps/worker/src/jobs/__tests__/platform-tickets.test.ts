// Platform ticket job: one command per read; an outage is recorded and changes no ticket (D-65).
import { expect, it } from 'vitest';
import { fakePlatformTickets } from '../../adapters/platform-tickets/index.ts';
import { runPlatformTicketsJob } from '../platform-tickets.ts';

function recordingKernel(failSync = false, failLink = false) {
  const calls: { name: string; input: unknown }[] = [];
  const execute = (cmd: { name: string }, _actor: unknown, input: unknown) => {
    calls.push({ name: cmd.name, input });
    if (failSync && cmd.name === 'tickets.platform.syncTickets')
      return Promise.reject(new Error('row 7: private text'));
    if (cmd.name === 'tickets.platform.autoLink')
      return failLink ? Promise.reject(new Error('locked')) : Promise.resolve({ linked: 1 });
    return Promise.resolve({ added: ['1'], changed: [] });
  };
  return { kernel: { execute } as unknown as Parameters<typeof runPlatformTicketsJob>[0], calls };
}

it('a good read becomes one sync, then the links follow', async () => {
  const k = recordingKernel();
  expect(await runPlatformTicketsJob(k.kernel, fakePlatformTickets([]))).toEqual({
    read: 0,
    added: 1,
    changed: 0,
    linked: 1,
  });
  expect(k.calls).toEqual([
    { name: 'tickets.platform.syncTickets', input: { center: 'eu', tickets: [] } },
    { name: 'tickets.platform.autoLink', input: { center: 'eu' } },
  ]);
});

it('an outage is recorded with its reason and syncs nothing', async () => {
  const k = recordingKernel();
  const center = fakePlatformTickets([]);
  center.fail = true;
  expect(await runPlatformTicketsJob(k.kernel, center)).toEqual({ failed: 'list: HTTP 502' });
  expect(k.calls).toEqual([
    { name: 'tickets.platform.recordSyncFailure', input: { center: 'eu', error: 'list: HTTP 502' } },
  ]);
});

it('a refused sync is recorded without its details', async () => {
  const k = recordingKernel(true);
  expect(await runPlatformTicketsJob(k.kernel, fakePlatformTickets([]))).toEqual({
    failed: 'the tickets could not be saved',
  });
});

it('links that fail do not turn a good read into a failed one', async () => {
  const k = recordingKernel(false, true);
  expect(await runPlatformTicketsJob(k.kernel, fakePlatformTickets([]))).toMatchObject({ linked: 'failed' });
  expect(k.calls.map((c) => c.name)).not.toContain('tickets.platform.recordSyncFailure');
});

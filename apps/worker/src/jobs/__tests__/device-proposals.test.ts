import { expect, it } from 'vitest';
import { checkRef, runDeviceProposalsJob } from '../device-proposals.ts';

const f = (kind: string, code: string, model: string | null = 'G6', awb: string | null = null) => ({
  ...{ kind, code, model, awb, otherStore: null },
});
function set(findings: object[], open: object[] = [], decided: object[] = []) {
  const written: { input: { rows: { sn: string }[]; source: string }; source: { ref: string } }[] = [];
  const kernel = {
    read: (q: { name: string }, _actor: unknown, i: { state?: string }) =>
      Promise.resolve(
        q.name === 'work.proposal.list'
          ? i.state === 'decided'
            ? decided
            : open
          : { stores: [{ siteId: 'site-1', findings }] },
      ),
    execute: (_c: unknown, actor: { via?: string }, input: (typeof written)[number]) => {
      expect(actor.via).toBe('ai-central');
      written.push(input);
      return Promise.resolve({});
    },
  };
  return {
    written,
    run: () => runDeviceProposalsJob(kernel as unknown as Parameters<typeof runDeviceProposalsJob>[0]),
  };
}

it('proposes what the platform lists or what arrived, once per store, with where it comes from', async () => {
  const { written, run } = set([
    f('not_registered', 'SN-1'),
    f('arrived_not_listed', 'SN-2', 'G6S', 'AWB-1'),
    // Nothing to add: another store has it, no serial number, gone from the platform, no model known.
    f('listed_elsewhere', 'SN-3', 'G6', 'AWB-1'),
    f('no_serial', 'ID-4', 'G6', 'AWB-1'),
    f('not_on_platform', 'SN-5'),
    f('arrived_not_listed', 'SN-6', null, 'AWB-1'),
  ]);
  expect(await run()).toEqual({ proposed: 1, devices: 2, refused: 0 });
  expect(written[0]).toMatchObject({
    targetCommand: 'devices.device.import',
    input: {
      siteId: 'site-1',
      rows: [{ sn: 'SN-1' }, { sn: 'SN-2', model: 'G6S' }],
      source: 'Device check: 1 on the device platform; 1 arrived with AWB-1',
    },
    source: { ref: checkRef('site-1') },
  });
});

it('asks once: not for a camera somebody proposed already, nor for one a person turned down', async () => {
  const proposal = (sn: string, status: string) => ({
    ...{ targetCommand: 'devices.device.register', status },
    input: { sn },
  });
  const findings = ['SN-1', 'SN-2', 'SN-3'].map((sn) => f('not_registered', sn));
  const { written, run } = set(findings, [proposal('sn-1', 'open')], [proposal('SN-2', 'rejected')]);
  await run();
  expect(written[0]?.input.rows).toEqual([{ sn: 'SN-3' }]);
  const none = set(findings.slice(0, 2), [proposal('SN-1', 'open')], [proposal('SN-2', 'rejected')]);
  expect(await none.run()).toEqual({ proposed: 0, devices: 0, refused: 0 });
});

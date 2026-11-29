// Shipment alerts job: what it asks core to do (the core query has its own integration test).
import { describe, expect, it } from 'vitest';
import { runShipmentAlertsJob, shipmentRef } from '../shipment-alerts.ts';

function recordingKernel(rows: unknown[]) {
  const calls: { name: string; input: unknown }[] = [];
  const kernel = {
    read: () => Promise.resolve(rows),
    execute: (cmd: { name: string }, _actor: unknown, input: unknown) => {
      calls.push({ name: cmd.name, input });
      return Promise.resolve({ created: [{}], existing: 0, skipped: [], withdrawn: [] });
    },
  };
  return { kernel: kernel as unknown as Parameters<typeof runShipmentAlertsJob>[0], calls };
}

describe('shipment alerts job', () => {
  it('raises R2 and R28 (P1) per store; withdraws the rest', async () => {
    const common = { carrier: 'DHL', awb: 'AWB0001', projectId: 'CLIENTA-GB-LON-001' };
    const k = recordingKernel([
      { id: 'sh1', siteId: 's1', r2: true, r28: false, ...common },
      { id: 'sh2', siteId: 's1', r2: false, r28: true, ...common },
    ]);
    await runShipmentAlertsJob(k.kernel);
    const raise = k.calls.find((c) => c.name === 'work.alert.raise')?.input as {
      alerts: { ref: string; level: string; title: string }[];
    };
    expect(raise.alerts.map((a) => [a.ref, a.level])).toEqual([
      [shipmentRef('R2', 'sh1', 's1'), 'P1'],
      [shipmentRef('R28', 'sh2', 's1'), 'P1'],
    ]);
    expect(raise.alerts[0]?.title).toContain('CLIENTA-GB-LON-001: shipment DHL AWB0001 not received');
    const resolve = k.calls.find((c) => c.name === 'work.alert.resolve')?.input as { refs: string[] };
    expect(resolve.refs).toEqual([shipmentRef('R28', 'sh1', 's1'), shipmentRef('R2', 'sh2', 's1')]);
  });
});

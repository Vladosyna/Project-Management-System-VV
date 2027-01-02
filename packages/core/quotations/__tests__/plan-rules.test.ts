// D-60 examples: the plan's quoted devices and the change between versions.
import { describe, expect, it } from 'vitest';
import { catalogue } from '../rules/catalogue.config.ts';
import { planChanges, quotedDevices } from '../rules/plan.ts';
import { sensorsOf } from '../rules/quotation.ts';

describe('installation plan (D-60)', () => {
  it('quotes sensors and edge devices by model, colours summed, accessories left out', () => {
    const devices = quotedDevices([
      { code: 'G6-W', count: 6 },
      { code: 'G6-B', count: 2 },
      { code: 'G6SWIFI-B', count: 1 },
      { code: 'CBOX', count: 1 },
      { code: 'POLE-20-40', count: 4 },
      { code: 'MOUNT-POLE', count: 4 },
    ]);
    expect(devices).toEqual([
      { model: 'G6', count: 8 },
      { model: 'G6S WiFi', count: 1 },
      { model: 'CBox', count: 1 },
    ]);
    // Time standard: every sensor counts, CBox does not (D-42).
    expect(sensorsOf(devices)).toBe(9);
  });

  it('counts G6H sensors in the time standard', () => {
    expect(sensorsOf(quotedDevices([{ code: 'G6H-W', count: 3 }]))).toBe(3);
  });

  it('reads a version saved before D-60 (model × count) unchanged', () => {
    expect(quotedDevices([{ model: 'G6', count: 10 }])).toEqual([{ model: 'G6', count: 10 }]);
  });

  it('lists what changed between versions: changed, added and removed lines', () => {
    expect(
      planChanges(
        [
          { code: 'G6-W', count: 6 },
          { code: 'CBOX', count: 1 },
          { code: 'BRACKET-W', count: 6 },
        ],
        [
          { code: 'G6-W', count: 8 },
          { code: 'CBOX', count: 1 },
          { code: 'MOUNT-POLE', count: 2 },
        ],
      ),
    ).toEqual([
      { item: 'G6-W', from: 6, to: 8 },
      { item: 'MOUNT-POLE', from: 0, to: 2 },
      { item: 'BRACKET-W', from: 6, to: 0 },
    ]);
  });
});

it('D-104: every sensor model has a white variant, its code is the model without spaces and "-W"', () => {
  for (const { model = '' } of catalogue.filter((c) => c.kind === 'sensor'))
    expect(catalogue.map((c) => c.code)).toContain(`${model.replace(/ /g, '').toUpperCase()}-W`);
});

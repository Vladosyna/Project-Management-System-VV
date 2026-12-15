// D-40/D-41/D-42 quotation arithmetic — invented prices, rates and counts, to the cent.
import { describe, expect, it } from 'vitest';
import { defaultStandard, grossUp, priced, standardHours, type Store } from '../rules/quotation.ts';

const full = (sensors: number, stores: number): Store[] =>
  Array.from({ length: stores }, (_, n) => ({
    scope: 'full',
    devices: [{ model: 'G6', count: Math.floor(sensors / stores) + (n < sensors % stores ? 1 : 0) }],
  }));
const total = (price: string, sensors: number, rate: string, hours: number) =>
  priced([
    { kind: 'device', label: 'G6', unitPrice: price, units: sensors },
    { kind: 'installation', label: 'Installation', unitPrice: rate, units: hours },
  ]).subtotal;

describe('time standard (D-40, D-42)', () => {
  it('partial N + 2, full 2N + 2 per store; N counts G6, G6S, G6 WiFi, B1 — not CBox', () => {
    expect(
      standardHours([
        {
          scope: 'full',
          devices: [
            { model: 'G6', count: 5 },
            { model: 'CBox', count: 1 },
          ],
        },
        {
          scope: 'partial',
          devices: [
            { model: 'B1', count: 1 },
            { model: 'G6S', count: 1 },
            { model: 'G6 WiFi', count: 1 },
          ],
        },
      ]),
    ).toBe(17);
  });

  it.each([
    ['A', 40, 8, 96],
    ['B', 90, 20, 220],
    ['C', 24, 5, 58],
    ['D', 30, 6, 72],
    ['E', 10, 4, 28],
    ['F', 16, 3, 38],
  ])('%s: %i sensors in %i stores, full → %i h', (_cc, sensors, stores, hours) => {
    expect(standardHours(full(sensors, stores))).toBe(hours);
  });
});

describe('DDP local VAT grosses up net prices (D-41)', () => {
  it('Spain 21 %, Serbia 20 %; reverse charge stays net', () => {
    expect([
      grossUp('8765.43', '21'),
      grossUp('543.21', '21'),
      grossUp('8765.43', '20'),
      grossUp('765.40', '20'),
    ]).toEqual(['10606.17', '657.28', '10518.52', '918.48']);
    expect(grossUp('8765.4', null)).toBe('8765.40');
  });
});

describe('totals to the cent', () => {
  it.each([
    ['A (DDP 21 %, 94 h)', grossUp('8765.43', '21'), 40, grossUp('543.21', '21'), 94, '486031.12'],
    ['B', '8765.43', 90, '543.21', 220, '908394.90'],
    ['C', '8765.43', 24, '765.40', 55, '252467.32'],
    ['D', '8765.43', 30, '543.21', 72, '302074.02'],
    ['E (DDP 20 %)', grossUp('8765.43', '20'), 10, grossUp('765.40', '20'), 25, '128147.20'],
    ['F', '8765.43', 16, '765.40', 38, '169332.08'],
  ])('%s', (_name, price, sensors, rate, hours, expected) => {
    expect(total(price, sensors, rate, hours)).toBe(expected);
  });
});

describe('a client time standard (D-63)', () => {
  it('uses the client hours per sensor and per store', () => {
    const std = { ...defaultStandard, perSensorFull: 1.5, perStore: 3 };
    expect(standardHours([{ scope: 'full', devices: [{ model: 'G6', count: 4 }] }], std)).toBe(9);
    expect(standardHours([{ scope: 'full', devices: [{ model: 'G6', count: 4 }] }])).toBe(10);
  });
});

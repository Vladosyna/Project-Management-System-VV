import { expect, it } from 'vitest';
import { inShipmentView, SHIPMENT_VIEWS, shipmentViewOf } from '../shipment-views.ts';

const views = (r: Parameters<typeof inShipmentView>[0]) => SHIPMENT_VIEWS.filter((v) => inShipmentView(r, v));

it('a shipment is in the view of what it waits for', () => {
  expect(views({ status: 'planned', confirmed: false, deliveredOn: null })).toEqual([
    ...['open', 'toConfirm', 'all'],
  ]);
  expect(views({ status: 'customs_hold', confirmed: true, deliveredOn: null })).toEqual(['open', 'all']);
  expect(views({ status: 'delivered', confirmed: true, deliveredOn: '2026-12-21' })).toEqual([
    ...['arrived', 'all'],
  ]);
  // Lost or back at the sender: no longer on the way.
  expect(views({ status: 'lost', confirmed: true, deliveredOn: null })).toEqual(['arrived', 'all']);
  expect(shipmentViewOf('nonsense')).toBe('open');
});

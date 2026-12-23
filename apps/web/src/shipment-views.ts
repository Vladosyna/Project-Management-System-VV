// The views of the Shipments list (D-69): what still travels or waits for a person comes first.
import type { ShipmentRow } from './api.ts';

export const SHIPMENT_VIEWS = ['open', 'toConfirm', 'arrived', 'all'] as const;
export type ShipmentView = (typeof SHIPMENT_VIEWS)[number];
export const shipmentViewOf = (value: string): ShipmentView =>
  SHIPMENT_VIEWS.find((v) => v === value) ?? 'open';

type Facts = Pick<ShipmentRow, 'status' | 'confirmed' | 'deliveredOn'>;
/** It arrived, came back or was lost: nothing more is expected of it. */
const isOver = (r: Facts) => r.deliveredOn !== null || ['delivered', 'returned', 'lost'].includes(r.status);

export function inShipmentView(r: Facts, view: ShipmentView): boolean {
  if (view === 'all') return true;
  if (view === 'toConfirm') return !r.confirmed;
  if (view === 'arrived') return r.confirmed && isOver(r);
  return !r.confirmed || !isOver(r);
}

/** D-80: said, never a blocker: the codes may follow. Spares may be parts without one. */
export const lacksCode = (r: Pick<ShipmentRow, 'purpose' | 'devices'>) =>
  r.purpose !== 'spares' && r.devices === 0;

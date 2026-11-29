// shipments permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const shipmentsPermissions = {
  proposeShipment: permission('shipments.shipment.propose', {
    description:
      'Propose a shipment for one store or a batch (E14 AC1): carrier, AWB, declared value, consignee (never a departed staff member), the stores and devices by SN. Every new shipment is a proposal until a person confirms it (AC2).',
    roles: ['director', 'pm'],
  }),
  confirmShipment: permission('shipments.shipment.confirm', {
    description:
      'Confirm a proposed shipment (a person only, never an AI agent); the declared value must be set (E14 AC1, AC2).',
    roles: ['director', 'pm'],
  }),
  confirmArrival: permission('shipments.shipment.confirmArrival', {
    description:
      'Confirm that a shipment arrived, with the day (a person only); clears R2 and is not overwritten by carrier updates.',
    roles: ['director', 'pm'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

// shipments permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const shipmentsPermissions = {
  proposeShipment: permission('shipments.shipment.propose', {
    description:
      'Propose a shipment for one store or a batch (E14 AC1): carrier, AWB, declared value, consignee (never a departed staff member), the stores and devices by SN. Every new shipment is a proposal until a person confirms it (AC2).',
    roles: ['director', 'pm'],
  }),
  setShipmentDevices: permission('shipments.shipment.setDevices', {
    description:
      'Set the devices one store gets in a shipment not confirmed yet, from scanned box codes or serial numbers matched with the factory list (D-77).',
    roles: ['director', 'pm'],
  }),
  checkCodes: permission('shipments.codes.check', {
    description: 'See what scanned or typed box codes are by the factory list, before saving them (D-77).',
    roles: ['director', 'pm'],
  }),
  confirmShipment: permission('shipments.shipment.confirm', {
    description:
      'Confirm a proposed shipment (a person only, never an AI agent); the declared value and, except for spares, the code or serial number of every device must be set (E14 AC1, AC2, D-77).',
    roles: ['director', 'pm'],
  }),
  recordTracking: permission('shipments.shipment.recordTracking', {
    description:
      'Apply a carrier tracking update (status and ETA) to a shipment by AWB, automatically (E14 AC2); idempotent by the update key.',
    roles: ['system'],
  }),
  confirmArrival: permission('shipments.shipment.confirmArrival', {
    description:
      'Confirm that a shipment arrived, with the day (a person only); clears R2 and is not overwritten by carrier updates.',
    roles: ['director', 'pm'],
  }),
  alerts: permission('shipments.alerts.read', {
    description:
      'For the hourly alert run: confirmed shipments not received 3 days after the ETA (R2) or held in customs (R28), with the stores they serve.',
    roles: ['system'],
  }),
  importDeviceCodes: permission('shipments.deviceCode.import', {
    description:
      'Import device label codes with their serial numbers (E14): a factory list or manual entry. A label already linked to another SN is reported, never overwritten.',
    roles: ['director', 'pm'],
  }),
  recordMovement: permission('shipments.device.recordMovement', {
    description:
      'Record where a device goes and why (E14): from a scanned label code or the SN — warehouse in, shipment, installer issue, installation, replacement, return.',
    roles: ['director', 'pm'],
  }),
  shipmentList: permission('shipments.shipmentList.read', {
    description:
      'The shipments list (E14, staff): carrier, AWB, status, ETA, delivered day, customs issue, declared value, consignee, whether confirmed, and the stores and devices it serves; open shipments first.',
    roles: ['director', 'pm', 'finance', 'management', 'sponsor', 'admin'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

// shipments permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const shipmentsPermissions = {
  proposeShipment: permission('shipments.shipment.propose', {
    description:
      'Propose a shipment for one store or a batch (E14 AC1): carrier, AWB, declared value, consignee (never a departed staff member), the stores and devices by SN. Every new shipment is a proposal until a person confirms it (AC2).',
    roles: ['director', 'pm', 'ai_agent'],
  }),
  setShipmentDevices: permission('shipments.shipment.setDevices', {
    description:
      'Set the devices of a shipment, one list for all its stores or the list of one store, before or after its confirmation, from scanned serial numbers matched with the factory list (D-77, D-80, D-81).',
    roles: ['director', 'pm'],
  }),
  setShipmentStores: permission('shipments.shipment.setStores', {
    description: 'Set the stores a shipment serves, until it is confirmed (E14 AC1, D-81).',
    roles: ['director', 'pm'],
  }),
  checkCodes: permission('shipments.codes.check', {
    description: 'See what scanned or typed codes are by the factory list, before saving them (D-77).',
    roles: ['director', 'pm', 'ai_agent'],
  }),
  confirmShipment: permission('shipments.shipment.confirm', {
    description:
      'Confirm a proposed shipment (a person only, never an AI agent); the declared value must be set, the codes of the devices may follow (E14 AC1, AC2, D-80).',
    roles: ['director', 'pm'],
  }),
  rejectShipment: permission('shipments.shipment.reject', {
    description:
      'Refuse a proposed shipment, with a reason: it is archived with its devices, which are free for another one. An AI agent never does; nothing is deleted.',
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
  tracked: permission('shipments.tracked.read', {
    description: 'For the tracking job: the open shipments of a carrier it asks for (E14 AC2).',
    roles: ['system'],
  }),
  alerts: permission('shipments.alerts.read', {
    description:
      'For the hourly alert run: confirmed shipments not received 3 days after the ETA (R2) or held in customs (R28), with the stores they serve.',
    roles: ['system'],
  }),
  importDeviceCodes: permission('shipments.deviceCode.import', {
    description:
      "Import device IDs with their serial numbers (E14): a factory list or manual entry. A device ID already linked to another SN is reported, never overwritten. The system loads the platform's list once a day (D-86).",
    roles: ['director', 'pm', 'system'],
  }),
  recordMovement: permission('shipments.device.recordMovement', {
    description:
      'Record where a device goes and why (E14): from the SN on its label or its device ID — warehouse in, shipment, installer issue, installation, replacement, return.',
    roles: ['director', 'pm'],
  }),
  shipmentList: permission('shipments.shipmentList.read', {
    description:
      'The shipments list (E14, staff): carrier, AWB, status, ETA, delivered day, customs issue, declared value, consignee, whether confirmed, and the stores and devices it serves; open shipments first.',
    roles: ['director', 'pm', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  deviceCheck: permission('shipments.deviceCheck.read', {
    description:
      'See where the device list in OCS, the device platform and the arrived shipments do not agree, per store (E4 AC3).',
    roles: ['director', 'pm', 'management', 'sponsor', 'ai_agent'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

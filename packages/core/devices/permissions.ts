// devices permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const devicesPermissions = {
  registerDevice: permission('devices.device.register', {
    description: 'Register a device on a project: SN, MAC, model, firmware, network, status (E4 AC1)',
    roles: ['director', 'pm', 'rnd'],
  }),
  importDevices: permission('devices.device.import', {
    description:
      'Register or update the devices of a project from a list: packing list, as-built (E4 AC2); a person, not an AI agent',
    roles: ['director', 'pm', 'rnd'],
  }),
  checkDeviceImport: permission('devices.deviceImport.check', {
    description: 'See what importing a device list would change, before importing it (E4 AC2)',
    roles: ['director', 'pm', 'rnd'],
  }),
  syncDevices: permission('devices.platform.syncDevices', {
    description:
      "Sync a project's devices and their online status from the device platform (system only, E4, D-29)",
    roles: ['system'],
  }),
  syncZones: permission('devices.platform.syncZones', {
    description: "Sync a project's zones (stores, areas, gates) from the device platform (system only, E4)",
    roles: ['system'],
  }),
  planZone: permission('devices.zone.plan', {
    description: 'Write down a store, area or gate of a mall before the platform lists it (D-82)',
    roles: ['director', 'pm'],
  }),
  withdrawZone: permission('devices.zone.withdraw', {
    description: 'Take out a zone planned by hand that no installation point uses (D-82)',
    roles: ['director', 'pm'],
  }),
  offlineDue: permission('devices.offline.due', {
    description: 'Devices offline longer than R15 allows on projects with alerts on (system only)',
    roles: ['system'],
  }),
  platformSites: permission('devices.platformSites.read', {
    description: 'Projects linked to a mall on the device platform, with their alerts switch (system only)',
    roles: ['system'],
  }),
  mallMatch: permission('devices.mallMatch.read', {
    description:
      'Stores not linked to a mall yet and the malls in use, for the daily mall match (system only)',
    roles: ['system'],
  }),
  planLiveChange: permission('devices.liveChange.plan', {
    description:
      'Plan a change to devices live at one or more stores, with its owner, sign-off and way back (R22, Change-management SOP).',
    roles: ['director', 'pm', 'rnd'],
  }),
  giveChangeNotice: permission('devices.liveChange.giveNotice', {
    description:
      'Record that the client was told of a change, approved it, or leaves it to Vionvision by contract (R22). OCS sends nothing.',
    roles: ['director', 'pm'],
  }),
  executeLiveChange: permission('devices.liveChange.execute', {
    description: 'Record a change to live devices as made; refused without the client notice (R22).',
    roles: ['director', 'pm', 'rnd'],
  }),
  confirmLiveChange: permission('devices.liveChange.confirm', {
    description:
      'Record how a change went, with the on-site check or platform log that shows it (Change-management SOP, step 6).',
    roles: ['director', 'pm', 'rnd'],
  }),
  withdrawLiveChange: permission('devices.liveChange.withdraw', {
    description: 'Withdraw a planned change that is not made yet, with the reason.',
    roles: ['director', 'pm', 'rnd'],
  }),
  liveChanges: permission('devices.liveChanges.read', {
    description: 'See the change calendar: planned and made changes to live devices (R22).',
    roles: ['director', 'pm', 'rnd', 'management', 'sponsor'],
  }),
  recordCapability: permission('devices.capability.record', {
    description:
      'Record what a device model can do, with its evidence; another answer to the same question needs a reason (D-34 C9, R21).',
    roles: ['director', 'rnd'],
  }),
  withdrawCapability: permission('devices.capability.archive', {
    description: 'Withdraw an answer of the capability matrix, with the reason (D-34 C9).',
    roles: ['director', 'rnd'],
  }),
  capabilities: permission('devices.capabilities.read', {
    description: 'See the capability matrix: feature, device model, firmware, algorithm, country (D-34 C9).',
    roles: ['director', 'pm', 'sales', 'rnd', 'management', 'sponsor'],
  }),
  siteDevices: permission('devices.siteDevices.read', {
    description: "See a project's devices: platform status, offline since, the gate each channel counts (E4)",
    roles: ['director', 'pm', 'sales', 'rnd', 'management', 'sponsor', 'ai_agent'],
  }),
  deviceGaps: permission('devices.deviceGaps.read', {
    description:
      'See the open stores whose cameras are offline or differ between the platform and OCS (D-98)',
    roles: ['director', 'pm', 'rnd', 'management', 'sponsor'],
  }),
  setVersions: permission('devices.device.setVersions', {
    description: 'Set firmware and algorithm version on devices of a project (D-31)',
    roles: ['director', 'pm', 'rnd'],
  }),
  recordFirmwareIssue: permission('devices.firmwareIssue.record', {
    description: 'Record a known problem of a firmware version of a model (D-31, R&D reference)',
    roles: ['director', 'rnd'],
  }),
  recordAccuracyTest: permission('devices.accuracyTest.record', {
    description: 'I8: record a counting point compared with a manual count, on a device of the store.',
    roles: ['director', 'pm', 'rnd'],
  }),
  importAccuracyTests: permission('devices.accuracyTest.import', {
    description: 'D-108: record the accuracy tests of a store from one test sheet.',
    roles: ['director', 'pm', 'rnd'],
  }),
  setPointOut: permission('devices.accuracyPoint.setOut', {
    description: 'D-108: note a counting point that cannot be tested yet and why, or that it is back.',
    roles: ['director', 'pm', 'rnd'],
  }),
  archiveAccuracyTest: permission('devices.accuracyTest.archive', {
    description: 'I8: take back a wrong accuracy test, with the reason; it is archived, never deleted.',
    roles: ['director', 'pm', 'rnd'],
  }),
  setAccuracyThreshold: permission('devices.accuracyThreshold.set', {
    description: 'I8: set the accuracy a client accepts per metric, with where it was agreed.',
    roles: ['director', 'pm'],
  }),
  accuracy: permission('devices.accuracy.read', {
    description: "I8: a store's accuracy tests with their percent and the verdict by the client's threshold.",
    roles: ['director', 'pm', 'rnd', 'sales', 'management', 'sponsor'],
  }),
  addDeviceRecord: permission('devices.deviceRecord.add', {
    description: 'D-76: write in the log of a device what was calibrated, tested or seen, and when.',
    roles: ['director', 'pm', 'rnd'],
  }),
  archiveDeviceRecord: permission('devices.deviceRecord.archive', {
    description:
      'D-76: take back a wrong entry of a device log, with the reason; it is archived, never deleted.',
    roles: ['director', 'pm', 'rnd'],
  }),
  deviceLog: permission('devices.deviceLog.read', {
    description: 'D-76: see the log of one device: entries with their photos and files, and accuracy tests.',
    roles: ['director', 'pm', 'rnd', 'sales', 'management', 'sponsor'],
  }),
  archiveFirmwareIssue: permission('devices.firmwareIssue.archive', {
    description: 'I9: archive a known problem that is solved or was wrong, with the reason.',
    roles: ['director', 'rnd'],
  }),
  batchIssues: permission('devices.batchIssues.read', {
    description: 'R47: stores with devices from a batch with a known problem (system only)',
    roles: ['system'],
  }),
  saveNetwork: permission('devices.network.save', {
    description:
      "Save what a client's firewall must open for one platform and region: address, IP and ports; replaces the list in force. A person only; the plain HTTP upload ports are refused (I10, D-87).",
    roles: ['admin', 'director'],
  }),
  setClientNetwork: permission('devices.clientNetwork.set', {
    description:
      "Say which platform and region a client's stores in a country report to; a person only (I10, D-87).",
    roles: ['admin', 'director', 'pm'],
  }),
  network: permission('devices.network.read', {
    description: 'The firewall lists in force and which one each client uses per country (I10, D-87).',
    roles: ['admin', 'director', 'pm', 'rnd'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

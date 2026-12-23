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
  offlineDue: permission('devices.offline.due', {
    description: 'Devices offline longer than R15 allows on projects with alerts on (system only)',
    roles: ['system'],
  }),
  platformSites: permission('devices.platformSites.read', {
    description: 'Projects linked to a mall on the device platform, with their alerts switch (system only)',
    roles: ['system'],
  }),
  siteDevices: permission('devices.siteDevices.read', {
    description: "See a project's devices: platform status, offline since, the gate each channel counts (E4)",
    roles: ['director', 'pm', 'sales', 'rnd', 'management', 'sponsor'],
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
  archiveFirmwareIssue: permission('devices.firmwareIssue.archive', {
    description: 'I9: archive a known problem that is solved or was wrong, with the reason.',
    roles: ['director', 'rnd'],
  }),
  batchIssues: permission('devices.batchIssues.read', {
    description: 'R47: stores with devices from a batch with a known problem (system only)',
    roles: ['system'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

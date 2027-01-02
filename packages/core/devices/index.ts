// devices — Devices registry: every camera and box per site with SN, MAC, model, firmware, network and status (E4)
// Public API: other modules and apps may import only what this file exports (02-architecture §2).
export { devicesPermissions } from './permissions.ts';
export { registerDevice } from './commands/register-device.ts';
export { syncDevices } from './commands/sync-devices.ts';
export { syncZones } from './commands/sync-zones.ts';
export { planZone, withdrawZone } from './commands/plan-zone.ts';
export { offlineDue } from './queries/offline-due.ts';
export { platformSites } from './queries/platform-sites.ts';
export { mallMatch } from './queries/mall-match.ts';
export { siteDevices } from './queries/site-devices.ts';
export { deviceGapsOfStores } from './queries/device-gaps.ts';
export { setVersions } from './commands/set-versions.ts';
export { recordFirmwareIssue } from './commands/record-firmware-issue.ts';
export { deviceForInstallation } from './register-installed.ts';
export { recordedDevice } from './recorded-device.ts';
export { activeZonesOf, linkedCameras, searchDevices, sitesWithCamerasUp } from './repository.ts';
export { archiveTest, recordAccuracyTest, setAccuracyThreshold } from './commands/accuracy.ts';
export { accuracy } from './queries/accuracy.ts';
export { archiveFirmwareIssue } from './commands/archive-firmware-issue.ts';
export { batchIssues } from './queries/batch-issues.ts';
export {
  confirmLiveChange,
  executeLiveChange,
  giveChangeNotice,
  planLiveChange,
  withdrawLiveChange,
} from './commands/live-change.ts';
export { liveChanges } from './queries/live-changes.ts';
export { recordCapability, withdrawCapability } from './commands/capability.ts';
export { capabilities } from './queries/capabilities.ts';
export { importDevices } from './commands/import-devices.ts';
export { checkDeviceImport } from './queries/import-check.ts';
export { addDeviceRecord, takeBackDeviceRecord } from './commands/device-record.ts';
export { deviceLog } from './queries/device-log.ts';
export { normaliseMac } from './mac.ts';
export { saveNetwork, setClientNetwork } from './commands/network.ts';
export { firewallOf, firewallOfMarket, network } from './queries/network.ts';
/** D-108: a whole test sheet, and the counting points that cannot be tested yet. */
export { importAccuracyTests, setPointOut } from './commands/accuracy-sheet.ts';

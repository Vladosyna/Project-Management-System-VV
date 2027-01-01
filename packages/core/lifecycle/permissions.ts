// lifecycle permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const lifecyclePermissions = {
  recordStep: permission('lifecycle.step.record', {
    description: 'Record a step reached on a project — base step or gate — with date and evidence (E3 AC1)',
    roles: ['director', 'pm', 'sales'],
  }),
  correctStep: permission('lifecycle.step.correct', {
    description:
      'Correct the date or the proof of a recorded step, with a reason; the old record stays in the history (D-92). An AI agent only proposes it.',
    roles: ['director', 'pm'],
  }),
  planInstallation: permission('lifecycle.installation.plan', {
    description: 'Set the planned installation date, only once the site card is complete (SOP-DEL-04 §1)',
    roles: ['director', 'pm'],
  }),
  siteLifecycle: permission('lifecycle.siteLifecycle.read', {
    description: "See a project's steps, gates, installation plan and readiness (E3)",
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  visitNotice: permission('lifecycle.visitNotice.read', {
    description:
      'The letter that tells a store when and where the installation team comes (SOP-DEL-03 §3, R57). It names the confirmed crew (D-101), never to an AI agent. A person addresses and sends it from the own mailbox; OCS never does.',
    roles: ['director', 'pm'],
  }),
  requestCalibration: permission('lifecycle.calibration.request', {
    description: 'Record that the calibration of a store was asked for, with the message (R10).',
    roles: ['director', 'pm', 'rnd'],
  }),
  openCalibrationAccess: permission('lifecycle.calibration.openAccess', {
    description:
      'Record from when and for how many hours the client opens access for the calibration (48 by default), needed where the client approves calibrations (D-98); not before the DPIA is approved (D-34 C2).',
    roles: ['director', 'pm', 'rnd'],
  }),
  completeCalibration: permission('lifecycle.calibration.complete', {
    description:
      'Record that a store, or one part of a large site, was calibrated, with the result; not before the DPIA is approved (D-34 C2, D-98).',
    roles: ['director', 'pm', 'rnd'],
  }),
  withdrawCalibration: permission('lifecycle.calibration.withdraw', {
    description: 'Withdraw a calibration request that will not go on, with the reason.',
    roles: ['director', 'pm', 'rnd'],
  }),
  siteCalibration: permission('lifecycle.siteCalibration.read', {
    description: "See a store's calibrations and whether its DPIA allows one.",
    roles: ['director', 'pm', 'rnd', 'management', 'sponsor'],
  }),
  calibrationQueue: permission('lifecycle.calibrationQueue.read', {
    description: 'See the stores waiting for their calibration and what each waits for.',
    roles: ['director', 'pm', 'rnd', 'management', 'sponsor'],
  }),
  calibrationGaps: permission('lifecycle.calibrationGaps.read', {
    description:
      'For the hourly alert run: stores installed with a DPIA and not calibrated (R50), or not 7 days after installation (R3), asked for without a DPIA (R10), access about to end (R11).',
    roles: ['system'],
  }),

  publicHolidays: permission('lifecycle.publicHolidays.read', {
    description: 'Public holidays on weekdays in the given countries, for planning installations (E3).',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  saveGateTemplate: permission('lifecycle.gateTemplate.save', {
    description: 'Create or replace the gate template of a scope: base, client, programme, country (D-32)',
    roles: ['director', 'sponsor'],
  }),
  archiveGateTemplate: permission('lifecycle.gateTemplate.archive', {
    description: 'Archive a gate template; its projects fall back to the next scope (D-32)',
    roles: ['director', 'sponsor'],
  }),
  gateTemplates: permission('lifecycle.gateTemplates.read', {
    description: 'See the gate templates and their scopes (D-32)',
    roles: ['director', 'sponsor', 'pm', 'management'],
  }),
  readinessGaps: permission('lifecycle.readinessGaps.read', {
    description:
      'For the hourly alert run: every active project, flagged when installation is within the readiness window and readiness is not confirmed (R9), or is 20 working days away or closer and readiness is not confirmed (R32, D-47), or has D−2 checklist items without evidence (R31, D-34 C3).',
    roles: ['system'],
  }),
  formReminders: permission('lifecycle.formReminders.read', {
    description:
      "For the hourly alert run: what the market still owes on the stores' forms: not started, incomplete at D−20, a promise past its date, a returned form not corrected (R34, R35, R38, R39, D-37).",
    roles: ['system'],
  }),
  formRechecks: permission('lifecycle.formRechecks.read', {
    description:
      "For the hourly alert run: what changed on the stores' forms after they were accepted, and the go/no-go it takes back (R43, D-37).",
    roles: ['system'],
  }),
  reopenGoNoGo: permission('lifecycle.goNoGo.reopen', {
    description:
      'Take a recorded go/no-go back from D−2 because a readiness item no longer holds (R43, D-37); the system only, a person records it again.',
    roles: ['system'],
  }),
  programmeTracker: permission('lifecycle.programmeTracker.read', {
    description:
      'The programme tracker (E11 AC3): every project with stage, planned installation, readiness and gates, by client, programme or country',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  weeklyReport: permission('lifecycle.weeklyReport.read', {
    description:
      "Friday weekly report per client (E11 AC1, D-44): the client's projects that changed in one week — steps recorded and planned installation dates set or moved",
    roles: ['director', 'pm', 'sales', 'finance', 'management', 'sponsor'],
  }),
  agreeInstallation: permission('lifecycle.installation.agree', {
    description:
      'Record that the planned installation date is agreed with the market (R8, D-44 (4)); a new planned date clears it.',
    roles: ['director', 'pm'],
  }),
  saveInstallationSchedule: permission('lifecycle.installationSchedule.save', {
    description:
      'Save an internal installation schedule for an existing site, or confirm it under SOP-DEL-04.',
    roles: ['director', 'pm'],
  }),
  readInstallationPoints: permission('lifecycle.installationPoints.read', {
    description: 'See proposal points, installation movements and platform status.',
    roles: ['director', 'pm', 'rnd'],
  }),
  saveInstallationPoint: permission('lifecycle.installationPoint.save', {
    description: 'Save a numbered sensor point of an active proposal.',
    roles: ['director', 'pm'],
  }),
  archiveInstallationPoint: permission('lifecycle.installationPoint.archive', {
    description: 'Archive a numbered sensor point of an active proposal.',
    roles: ['director', 'pm'],
  }),
  installAtPoint: permission('lifecycle.installationPoint.install', {
    description: 'Record a device installation movement at a proposal point.',
    roles: ['director', 'pm'],
  }),
  readInstallerReadings: permission('lifecycle.installerReadings.read', {
    description: 'See the camera labels an installer read at the points of a store, not settled yet (D-83).',
    roles: ['director', 'pm', 'rnd'],
  }),
  confirmReading: permission('lifecycle.installerReading.confirm', {
    description: 'Confirm a camera an installer read at a point; it is then installed there (D-83).',
    roles: ['director', 'pm'],
  }),
  refuseReading: permission('lifecycle.installerReading.refuse', {
    description: 'Refuse a camera an installer read at a point, with the reason (D-83).',
    roles: ['director', 'pm'],
  }),
  stockCheck: permission('lifecycle.stockCheck.read', {
    description:
      'For the hourly alert run (R44, D-59): the stores 10 working days or closer to their installation, with what is short after store and installer stock.',
    roles: ['system'],
  }),
  recordStoreFact: permission('lifecycle.storeFact.record', {
    description:
      'Record what a source states about a store (sensors or installation date) when it differs from OCS: the value is then "to confirm" (D-85). It changes no value; an AI agent may record it.',
    roles: ['director', 'pm', 'sales', 'ai_agent'],
  }),
  settleStoreFact: permission('lifecycle.storeFact.settle', {
    description:
      'Settle which of the stated values of a store is valid, with the reason (D-85). A person only; the statements stay on record.',
    roles: ['director', 'pm'],
  }),
  readStoreFacts: permission('lifecycle.storeFacts.read', {
    description: 'See the values sources state about a store beside the one OCS uses (D-85).',
    roles: ['director', 'pm', 'sales', 'rnd', 'management', 'sponsor', 'ai_agent'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

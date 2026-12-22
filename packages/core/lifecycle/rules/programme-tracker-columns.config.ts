// E11 AC3 (D-34 C5): the columns of the programme tracker export that replaces the hand-kept tracker, in order. Key
// dates are the SOP-DEL-04 base steps (E3 AC1, installation-plan.config.ts); gates follow, one column each, in the
// order the client's gate template gives them (E3 AC3); then the E13 commercial status, only for roles that may
// read it. A PM adjusts the export by editing this list (a reviewed change); the exporter reads only this config.
export const programmeTrackerColumns = {
  cite: 'E11 AC3, D-34 C5; SOP-DEL-04 §1 (base steps)',
  /** One column per entry; `step` columns carry the date the step was recorded (blank until then); `step` and
   * `date` columns are written as real dates in the XLSX export. */
  columns: [
    { key: 'projectId', from: 'projectId' },
    { key: 'site', from: 'name' },
    { key: 'country', from: 'countryCode' },
    { key: 'city', from: 'cityName' },
    { key: 'standard', from: 'standard' },
    { key: 'stage', from: 'stage' },
    /** D-69 (3): open, on_hold or closed. */
    { key: 'status', from: 'status' },
    { key: 'cardReceived', step: 'card_received' },
    { key: 'readinessConfirmed', step: 'readiness_confirmed' },
    { key: 'plannedInstallation', from: 'plannedInstallationDate', date: true },
    { key: 'installed', step: 'installed' },
    { key: 'accepted', step: 'accepted' },
    { key: 'readinessAtRisk', from: 'readinessAtRisk' },
  ],
  /** E13 AC1: appended only when the actor may read commercial data (commercial.portfolio.read). */
  commercial: ['poCount', 'poEur', 'dpia', 'lpa'],
} as const;

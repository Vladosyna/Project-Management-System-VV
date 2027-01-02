// org permissions — one entry per command and query, with the roles that hold it.
// `pnpm gen:matrix` renders them into docs/ocs/permission-matrix.md.
import { permission } from '../kernel/index.ts';

export const orgPermissions = {
  createClient: permission('org.client.create', {
    description: 'Create a client (top of the SOP-DEL-02 hierarchy)',
    roles: ['director', 'admin'],
  }),
  clientList: permission('org.client.list', {
    description: 'See the clients the signed-in person may see: short code and name (E1)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  setClientArchived: permission('org.client.setArchived', {
    description:
      'Archive a client with its stores when none of them is open, or restore it, with a reason; a person only (D-106)',
    roles: ['director'],
  }),
  createSite: permission('org.site.create', {
    description: 'Create a project/site; generates its Project ID',
    roles: ['director', 'admin'],
  }),
  siteList: permission('org.site.list', {
    description:
      'See the projects/sites the signed-in person may see, with Project ID, city and standard (E1)',
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'ai_agent'],
  }),
  changeStandard: permission('org.site.changeStandard', {
    description: "Change a site's standard L ↔ S (D-25)",
    roles: ['director', 'admin', 'pm'],
  }),
  programmeList: permission('org.programme.list', {
    description: "See a client's programmes, to place a store in one (SOP-DEL-02 §3)",
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin'],
  }),
  createProgramme: permission('org.programme.create', {
    description: 'Create a programme under a client (optional level, SOP-DEL-02 §3)',
    roles: ['director', 'admin'],
  }),
  createPartner: permission('org.partner.create', {
    description: 'Register a partner company (real name, staff only)',
    roles: ['director', 'admin'],
  }),
  setPartnerLanguages: permission('org.partner.setLanguages', {
    description:
      "Record the languages an installer's team works in on site, ISO 639-1 codes (staff only, D-58 I5)",
    roles: ['director', 'admin', 'pm'],
  }),
  setPartnerCountries: permission('org.partner.setCountries', {
    description: 'Record the countries an installer works in beside its own, ISO 3166-1 codes (staff only)',
    roles: ['director', 'admin', 'pm'],
  }),
  assignPartner: permission('org.partner.assign', {
    description: 'Assign a partner to a client under the next Partner letter',
    roles: ['director', 'admin', 'pm'],
  }),
  partnerLabels: permission('org.partner.labels', {
    description: "See a client's partners as Partner A/B/C (no real names)",
    roles: ['director', 'pm', 'sales', 'rnd', 'finance', 'management', 'sponsor', 'admin', 'client'],
  }),
  partnerList: permission('org.partner.list', {
    description: 'See partners with real names and their client letters (staff)',
    roles: ['director', 'admin', 'pm'],
  }),
  setDeviceAlerts: permission('org.site.setDeviceAlerts', {
    description:
      'Link a project to its mall on the device platform and switch its offline alerts on or off (E4); the system links a store whose name the platform has exactly, alerts off (Vlad, 24 Dec)',
    roles: ['director', 'pm', 'system'],
  }),
  setSiteStatus: permission('org.site.setStatus', {
    description: 'Put a store on hold, close it (with a reason) or open it again (D-69)',
    roles: ['director', 'pm'],
  }),
  setComplianceScope: permission('org.complianceScope.set', {
    description:
      'Set whether a client agrees DPIA and LPA per store or once per country (D-45); per country, a country record covers every store.',
    roles: ['director'],
  }),
  setCalibrationApproval: permission('org.calibrationApproval.set', {
    description:
      'Set whether a client approves every calibration in its own system before it starts (D-98); large sites (L) never wait for it.',
    roles: ['director'],
  }),
  recordSystemAccess: permission('org.systemAccess.record', {
    description:
      "I6: record who of us holds which role in a client's system, from when and until when. Never a password or token.",
    roles: ['director', 'admin', 'pm'],
  }),
  extendSystemAccess: permission('org.systemAccess.extend', {
    description: "I6: record the new end date of a role in a client's system.",
    roles: ['director', 'admin', 'pm'],
  }),
  revokeSystemAccess: permission('org.systemAccess.revoke', {
    description: "I6: record that a role in a client's system was given back; the entry stays.",
    roles: ['director', 'admin', 'pm'],
  }),
  systemAccessList: permission('org.systemAccess.read', {
    description:
      "I6: the register of our roles in the clients' systems: expiring within 7 days, expired, or held by somebody who left first (R45).",
    roles: ['director', 'admin', 'pm', 'system'],
  }),
  // gen:permissions — `pnpm gen:command` and `pnpm gen:query` add entries above this line.
};

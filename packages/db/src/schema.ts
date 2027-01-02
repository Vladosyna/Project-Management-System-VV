// Drizzle table definitions. Source of truth for the database is migrations/*.sql;
// schema-drift.int.test.ts fails when these definitions and the migrated database disagree.
import {
  bigint,
  boolean,
  date,
  inet,
  integer,
  jsonb,
  numeric,
  pgSchema,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const actorKinds = ['staff', 'client', 'partner', 'system', 'market'] as const;
export type ActorKind = (typeof actorKinds)[number];

export const auditEvent = pgTable('audit_event', {
  id: uuid('id').primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  actorId: uuid('actor_id').notNull(),
  actorKind: text('actor_kind', { enum: actorKinds }).notNull(),
  actorVia: text('actor_via'),
  command: text('command').notNull(),
  description: text('description').notNull(),
  objectType: text('object_type').notNull(),
  objectId: text('object_id').notNull(),
  clientId: uuid('client_id'),
  before: jsonb('before'),
  after: jsonb('after'),
  source: text('source').notNull(),
});

export const outbox = pgTable('outbox', {
  id: uuid('id').primaryKey(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').notNull(),
  clientId: uuid('client_id'),
  status: text('status', { enum: ['pending', 'done', 'dead'] })
    .notNull()
    .default('pending'),
  attempts: integer('attempts').notNull().default(0),
  availableAt: timestamp('available_at', { withTimezone: true }).notNull().defaultNow(),
  lastError: text('last_error'),
});

/** Schema `auth` (migration 0002). better-auth owns the credential tables; business code reads these. */
export const authSchema = pgSchema('auth');

/** Safe user columns; credentials live in auth.account / auth."twoFactor" / auth.passkey (ocs_auth only). */
export const authUser = authSchema.table('user', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  emailVerified: boolean('emailVerified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('createdAt', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updatedAt', { withTimezone: true }).notNull().defaultNow(),
  twoFactorEnabled: boolean('twoFactorEnabled').default(false),
  kind: text('kind', { enum: actorKinds }).notNull(),
  archivedAt: timestamp('archivedAt', { withTimezone: true }),
});

export const invitation = authSchema.table('invitation', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  kind: text('kind', { enum: ['staff', 'client', 'partner'] }).notNull(),
  roles: text('roles').array().notNull(),
  /** 0080: the installer company the person joins. */
  partnerId: uuid('partner_id'),
  tokenHash: text('token_hash').notNull(),
  invitedBy: uuid('invited_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  acceptedUserId: uuid('accepted_user_id'),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
});

export const userRole = authSchema.table('user_role', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  role: text('role').notNull(),
  grantedBy: uuid('granted_by').notNull(),
  grantedAt: timestamp('granted_at', { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
});

/** Migration 0042 (D-61): an AI agent's personal token — only its SHA-256 hash; at most 90 days; revoke, never delete. */
export const agentToken = authSchema.table('agent_token', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  tokenHash: text('token_hash').notNull(),
  hint: text('hint').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
});

/** Migration 0003. The tenant: its id is the client id other tables carry. Archive, never delete. */
export const client = pgTable('client', {
  id: uuid('id').primaryKey(),
  shortCode: text('short_code').notNull().unique(),
  name: text('name').notNull(),
  /** D-45 (0027): DPIA and LPA agreed per store or once per country. */
  complianceScope: text('compliance_scope', { enum: ['site', 'country'] })
    .notNull()
    .default('site'),
  /** D-98 (0095): the client approves every calibration in its own system and opens access for some hours. */
  calibrationApproval: boolean('calibration_approval').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0004. One SOP-DEL-02 project/site; project_id is immutable (trigger). Archive, never delete. */
export const site = pgTable('site', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  projectId: text('project_id').notNull().unique(),
  countryCode: text('country_code').notNull(),
  cityCode: text('city_code').notNull(),
  cityName: text('city_name').notNull(),
  runningNo: integer('running_no').notNull(),
  name: text('name').notNull(),
  standard: text('standard', { enum: ['L', 'S'] }).notNull(),
  programmeId: uuid('programme_id'),
  salesOwnerId: uuid('sales_owner_id'),
  /** Answers for the store and owns its alerts. */
  pmId: uuid('pm_id'),
  /** D-89 (0089): the PMs beside the main one. */
  extraPmIds: uuid('extra_pm_ids').array().notNull().default([]),
  /** D-98 (0095): looks after the devices and the calibration of the store. */
  engineerId: uuid('engineer_id'),
  /** Migration 0015: the mall on the device platform (plazaUnid). */
  platformRef: text('platform_ref'),
  /** Migration 0102 (R58): what the platform says of the store; never the store's own status. */
  platformStatus: text('platform_status', { enum: ['open', 'closed', 'pending'] }),
  /** Migration 0015: offline alerts on or off for this project (checkbox, off by default). */
  deviceAlertsEnabled: boolean('device_alerts_enabled').notNull().default(false),
  /** Migration 0018 (E3): the client's gate template for this project, and the planned installation date. */
  gateTemplateId: uuid('gate_template_id'),
  plannedInstallationDate: date('planned_installation_date'),
  /** R8 (0030, D-44): when the planned date was agreed with the market; NULL = not agreed. */
  installationAgreedOn: date('installation_agreed_on', { mode: 'string' }),
  /** Migration 0050 (D-69 (3)): on hold and closed carry a reason and leave the counts, alerts and schedule. */
  status: text('status', { enum: ['open', 'on_hold', 'closed'] })
    .notNull()
    .default('open'),
  statusReason: text('status_reason'),
  statusSince: date('status_since', { mode: 'string' }),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0045. Internal installation schedule details (E3, SOP-DEL-04 §1). */
export const installationSchedule = pgTable('installation_schedule', {
  siteId: uuid('site_id')
    .primaryKey()
    .references(() => site.id),
  clientId: uuid('client_id')
    .notNull()
    .references(() => client.id),
  revision: uuid('revision').notNull(),
  status: text('status', { enum: ['confirmed', 'tentative', 'unscheduled', 'blocked'] }).notNull(),
  date: date('date'),
  localTime: text('local_time'),
  owner: text('owner'),
  installer: text('installer'),
  nextStep: text('next_step'),
  source: text('source'),
});

/** D-67 proposal (0048): a numbered sensor on a versioned site proposal. */
export const siteInstallationPoint = pgTable('site_installation_point', {
  id: uuid('id').primaryKey(),
  siteId: uuid('site_id').notNull(),
  clientId: uuid('client_id').notNull(),
  proposalId: uuid('proposal_id').notNull(),
  revision: uuid('revision').notNull(),
  pointNo: integer('point_no').notNull(),
  model: text('model').notNull(),
  location: text('location'),
  /** 0079 (D-82): the store, area or gate of the mall it is in. */
  zoneId: uuid('zone_id'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0005. Optional level under a client (SOP-DEL-02 §3). Archive, never delete. */
export const programme = pgTable('programme', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0006. Real partner names — staff only (CLAUDE.md §3 rule 5). Archive, never delete. */
export const partner = pgTable('partner', {
  id: uuid('id').primaryKey(),
  realName: text('real_name').notNull(),
  countryCode: text('country_code').notNull(),
  /** 0073: ISO 639-1 codes the team works in; null = not asked yet. */
  languages: text('languages').array(),
  /** 0087: ISO 3166-1 alpha-2 codes it works in beside its own country; null = none named. */
  workCountries: text('work_countries').array(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0080 (D-83). A person of an installer company; its access is ended on the account, the row stays. */
export const partnerUser = pgTable('partner_user', {
  userId: uuid('user_id').primaryKey(),
  partnerId: uuid('partner_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Migration 0081 (D-81, D-83). A camera label an installer read at a point; the PM confirms or refuses it. */
export const installerReading = pgTable('installer_reading', {
  id: uuid('id').primaryKey(),
  jobId: uuid('job_id').notNull(),
  pointId: uuid('point_id').notNull(),
  siteId: uuid('site_id').notNull(),
  clientId: uuid('client_id').notNull(),
  code: text('code').notNull(),
  note: text('note'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  outcome: text('outcome').$type<'confirmed' | 'refused'>(),
  settledBy: uuid('settled_by'),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  settledReason: text('settled_reason'),
});

/** Migration 0082 (PC AC2, D-50). The people an installer sends to a job; the newest list of a job counts. */
export const installerCrew = pgTable('installer_crew', {
  id: uuid('id').primaryKey(),
  jobId: uuid('job_id').notNull(),
  clientId: uuid('client_id').notNull(),
  members: jsonb('members')
    /** `passport` (D-101): its number, for the letter to the store only; lists from before it have none. */
    .$type<
      {
        firstName: string;
        lastName: string;
        phone: string;
        vehicle: string | null;
        passport?: string | null;
      }[]
    >()
    .notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  outcome: text('outcome').$type<'confirmed' | 'refused'>(),
  settledBy: uuid('settled_by'),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  settledReason: text('settled_reason'),
});

/** Migration 0097. The site page of a store as its installer sees it in the cabinet (E12 AC2); the newest copy counts. */
export const installerPage = pgTable('installer_page', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  content: jsonb('content')
    .$type<{
      devices: { item: string; count: number }[];
      facts: { key: string; label: string; answer: string | null }[];
      readiness: { label: string; answer: string | null }[];
    }>()
    .notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0006. A partner working for a client; the client sees only `Partner <letter>`. */
export const partnerAssignment = pgTable('partner_assignment', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  partnerId: uuid('partner_id').notNull(),
  letter: text('letter').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Device life cycle (data-model.md "Device"); the CHECK in migration 0007 lists the same values. */
export const DEVICE_STATUSES = [
  'planned',
  'shipped',
  'received',
  'installed',
  'online',
  'calibrated',
  'faulty',
  'lost',
] as const;

/** Migration 0007. One device in the registry (E4); SN and MAC unique among active rows (R6). Archive, never delete. */
/** Device platform status (07-integrations: 0 offline, 1 online, 3 disabled); migration 0015 CHECK. */
export const DEVICE_PLATFORM_STATUSES = ['online', 'offline', 'disabled'] as const;

export const device = pgTable('device', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  sn: text('sn').notNull(),
  mac: text('mac'),
  model: text('model').notNull(),
  firmware: text('firmware'),
  /** Migration 0017 (D-31): by hand now, from the device platform later. */
  algorithmVersion: text('algorithm_version'),
  switchName: text('switch_name'),
  switchPort: text('switch_port'),
  ip: inet('ip'),
  status: text('status', { enum: DEVICE_STATUSES }).notNull().default('planned'),
  replacedById: uuid('replaced_by_id'),
  /** Migration 0015: what the device platform last said; separate from the delivery life cycle. */
  platformStatus: text('platform_status', { enum: DEVICE_PLATFORM_STATUSES }),
  /** Migration 0015: when OCS first saw it offline (set only while offline; R15 measures from it). */
  offlineSince: timestamp('offline_since', { withTimezone: true }),
  syncedAt: timestamp('synced_at', { withTimezone: true }),
  /** Migration 0016: when registered in OCS by SN (manual or import); null: only from the platform so far. */
  registeredAt: timestamp('registered_at', { withTimezone: true }),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Handover Card life cycle (SOP-DEL-01 §8); the CHECK in migration 0008 lists the same values. */
export const HANDOVER_CARD_STATUSES = [
  'draft',
  'submitted',
  'accepted',
  'accepted_with_conditions',
  'returned',
] as const;

/** Migration 0008. One version of a project's Handover Card (SOP-DEL-01 Annex B). Internal only. */
export const handoverCard = pgTable('handover_card', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  version: integer('version').notNull(),
  package: text('package', { enum: ['full', 'light'] }).notNull(),
  status: text('status', { enum: HANDOVER_CARD_STATUSES }).notNull().default('draft'),
  content: jsonb('content').notNull().default({}),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  submittedBy: uuid('submitted_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0008. One SOP-DEL-01 §6 checklist item covered by a card: provided, or N/A with a reason. */
export const handoverItem = pgTable('handover_item', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  cardId: uuid('card_id').notNull(),
  code: text('code').notNull(),
  status: text('status', { enum: ['provided', 'na'] }).notNull(),
  value: text('value'),
  fileRef: text('file_ref'),
  naReason: text('na_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0009. Delivery's decision on one Handover Card version (SOP-DEL-01 §8). Internal only. */
export const intakeDecision = pgTable('intake_decision', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  cardId: uuid('card_id').notNull().unique(),
  decision: text('decision', { enum: ['accepted', 'accepted_with_conditions', 'returned'] }).notNull(),
  folderStandard: text('folder_standard', { enum: ['L', 'S', 'mixed'] }).notNull(),
  reasons: text('reasons'),
  assignedPmId: uuid('assigned_pm_id'),
  handoverMeeting: date('handover_meeting', { mode: 'string' }),
  transferDate: date('transfer_date', { mode: 'string' }),
  decidedBy: uuid('decided_by').notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0009. A non-blocking item missing at acceptance, with its deadline (SOP-DEL-01 §8). */
export const intakeCondition = pgTable('intake_condition', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  decisionId: uuid('decision_id').notNull(),
  itemCode: text('item_code').notNull(),
  text: text('text').notNull(),
  deadline: date('deadline', { mode: 'string' }).notNull(),
  status: text('status', { enum: ['open', 'met', 'expired'] })
    .notNull()
    .default('open'),
  metAt: timestamp('met_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0009. Delivery starts before acceptance, authorised in writing (SOP-DEL-01 §9). */
export const conditionalStart = pgTable('conditional_start', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  cardId: uuid('card_id').notNull(),
  authorisedBy: uuid('authorised_by').notNull(),
  missingItems: text('missing_items').array().notNull(),
  deadline: date('deadline', { mode: 'string' }).notNull(),
  writtenRef: text('written_ref').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0010. Restricted Internal Notes (group F): Sales owner, PM, director, sponsor only (D-28). */
export const restrictedNote = pgTable('restricted_note', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  itemCode: text('item_code'),
  body: text('body').notNull(),
  authorId: uuid('author_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0011. An action with an owner and a due date (E5 AC1, SOP-DEL-03). Archive, never delete. */
export const action = pgTable('action', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id'),
  title: text('title').notNull(),
  ownerId: uuid('owner_id'),
  ownerName: text('owner_name'),
  due: date('due', { mode: 'string' }).notNull(),
  status: text('status', { enum: ['open', 'in_progress', 'done', 'cancelled'] })
    .notNull()
    .default('open'),
  doneAt: timestamp('done_at', { withTimezone: true }),
  /** 0036: when a withdrawn alert action was cancelled (E5 AC4 feed); NULL for older rows. */
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  sourceKind: text('source_kind', {
    enum: ['manual', 'mail', 'dingtalk', 'meeting', 'visit', 'alert', 'comment'],
  }).notNull(),
  sourceRef: text('source_ref'),
  commentId: uuid('comment_id'),
  visitId: uuid('visit_id'),
  /** 0051 (D-69 (2)): the store's next step; at most one open action per store. */
  isNextStep: boolean('is_next_step').notNull().default(false),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0012. A comment or update on a project with @mentions (E5 AC2). Archive, never delete. */
export const comment = pgTable('comment', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id'),
  body: text('body').notNull(),
  mentions: uuid('mentions').array().notNull().default([]),
  authorId: uuid('author_id').notNull(),
  sourceKind: text('source_kind', { enum: ['manual', 'mail', 'dingtalk', 'meeting', 'visit', 'alert'] })
    .notNull()
    .default('manual'),
  sourceRef: text('source_ref'),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Visit types of SOP-DEL-03 §2; the CHECK in migration 0013 lists the same values. */
export const VISIT_TYPES = [
  'site_survey',
  'technical_inspection',
  'installation',
  'commissioning',
  'maintenance',
] as const;

/** Migration 0013. Same-day internal record of a site visit (SOP-DEL-03 §5.1). Archive, never delete. */
export const visit = pgTable('visit', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  type: text('type', { enum: VISIT_TYPES }).notNull(),
  visitDate: date('visit_date', { mode: 'string' }).notNull(),
  attendees: jsonb('attendees').$type<{ name: string; side: 'vv' | 'client' | 'third_party' }[]>().notNull(),
  summary: text('summary').notNull(),
  decided: jsonb('decided').$type<{ text: string; agreedWith: string }[]>().notNull().default([]),
  discussed: jsonb('discussed').$type<string[]>().notNull().default([]),
  keyPoints: text('key_points'),
  coverageDone: integer('coverage_done').notNull(),
  coverageTotal: integer('coverage_total').notNull(),
  coverageGap: text('coverage_gap'),
  followUp: text('follow_up'),
  escalate: boolean('escalate').notNull().default(false),
  minutesRef: text('minutes_ref'),
  svrNo: integer('svr_no'),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  recordedBy: uuid('recorded_by').notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0015. A mall's areas (stores) and gates, as on the device platform. Archive, never delete. */
export const zone = pgTable('zone', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  kind: text('kind', { enum: ['area', 'gate'] }).notNull(),
  /** 0079 (D-82): empty for a zone planned by hand, until the platform lists it. */
  platformRef: text('platform_ref'),
  name: text('name').notNull(),
  entrance: boolean('entrance').notNull().default(false),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0015. Which gate each channel of a device counts. Internal only; updated in place, never deleted. */
export const deviceChannel = pgTable(
  'device_channel',
  {
    deviceId: uuid('device_id').notNull(),
    channelNo: integer('channel_no').notNull(),
    clientId: uuid('client_id').notNull(),
    siteId: uuid('site_id').notNull(),
    zoneId: uuid('zone_id'),
  },
  (t) => [primaryKey({ columns: [t.deviceId, t.channelNo] })],
);

/** Migration 0017 (D-31). Known problems of a firmware version of a model; R&D reference data, staff only. */
export const firmwareIssue = pgTable('firmware_issue', {
  id: uuid('id').primaryKey(),
  model: text('model').notNull(),
  firmware: text('firmware').notNull(),
  summary: text('summary').notNull(),
  severity: text('severity', { enum: ['info', 'degraded', 'critical'] }).notNull(),
  source: text('source'),
  /** 0066 (I9): a batch, by the start of the SN or by the shipment. */
  snPrefix: text('sn_prefix'),
  shipmentId: uuid('shipment_id'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0018 (E3, SOP-DEL-04). A client's gates in order; internal configuration. */
export const gateTemplate = pgTable('gate_template', {
  id: uuid('id').primaryKey(),
  /** Migration 0019: scope — null client is the base template; country narrows a client or programme. */
  clientId: uuid('client_id'),
  programmeId: uuid('programme_id'),
  countryCode: text('country_code'),
  updatedBy: uuid('updated_by'),
  name: text('name').notNull(),
  gates: jsonb('gates')
    .$type<{ key: string; name: string; order: number; readinessDays?: number }[]>()
    .notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** Migration 0018 (E3). A step reached on a project: base step or gate key; never edited, only archived. */
export const siteStep = pgTable('site_step', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  step: text('step').notNull(),
  doneOn: date('done_on').notNull(),
  actorId: uuid('actor_id').notNull(),
  evidence: text('evidence'),
  /** D-70 (0054): where the proof is. */
  evidenceKind: text('evidence_kind', { enum: ['email', 'file', 'record'] }),
  note: text('note'),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-71 (0055): the handover is off for one client's market; switching it on again archives the row. Internal. */
export const handoverOff = pgTable('handover_off', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  /** Null (0103, D-105): the client in every country. */
  countryCode: text('country_code'),
  reason: text('reason').notNull(),
  setBy: uuid('set_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-107 (0104): the warranty of a client's stores, for one country or (null) every country. Internal. */
export const warrantyTerm = pgTable('warranty_term', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code'),
  months: integer('months').notNull(),
  startsAt: text('starts_at', { enum: ['delivered', 'installed', 'accepted'] }).notNull(),
  reference: text('reference').notNull(),
  setBy: uuid('set_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** MI-5 (0057): the link through which one client's market fills its forms; only the token's hash. Internal. */
export const marketLink = pgTable('market_link', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  /** 0096 (D-99): the e-mail domains whose people may sign in; empty = nobody. */
  emailDomains: text('email_domains').array().notNull().default([]),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  revokedBy: uuid('revoked_by'),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
});

/** MI-5 (0058): a named person of the market who fills forms through a link; the actor id of kind `market`. */
export const marketContributor = pgTable('market_contributor', {
  id: uuid('id').primaryKey(),
  linkId: uuid('link_id').notNull(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
});

/** MI-5 (0064): a store the market proposes; a person creates it (site_id) or refuses with a reason. */
export const marketStoreProposal = pgTable('market_store_proposal', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  name: text('name').notNull(),
  cityName: text('city_name').notNull(),
  address: text('address'),
  openingOn: date('opening_on'),
  note: text('note'),
  proposedBy: uuid('proposed_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  status: text('status', { enum: ['open', 'accepted', 'rejected'] })
    .notNull()
    .default('open'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  rejectReason: text('reject_reason'),
  siteId: uuid('site_id'),
});

/** MI-5 (0059): one-time codes and sessions of the market's people; hashes only, read by the system alone. */
export const marketCode = pgTable('market_code', {
  id: uuid('id').primaryKey(),
  contributorId: uuid('contributor_id').notNull(),
  codeHash: text('code_hash').notNull(),
  attempts: integer('attempts').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});
export const marketSession = pgTable('market_session', {
  id: uuid('id').primaryKey(),
  contributorId: uuid('contributor_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

/** Migration 0021. Client data: RLS in the migration; archive, never delete. */
export const intakeDispute = pgTable('intake_dispute', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  decisionId: uuid('decision_id').notNull().unique(),
  reason: text('reason').notNull(),
  raisedBy: uuid('raised_by').notNull(),
  raisedAt: timestamp('raised_at', { withTimezone: true }).notNull().defaultNow(),
  dueOn: date('due_on', { mode: 'string' }).notNull(),
  outcome: text('outcome', { enum: ['upheld', 'overturned'] }),
  outcomeNote: text('outcome_note'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-34 N2: commercial status per site (0022). Money in the original currency and in EUR with the rate used. */
/** D-45: the part of the work a PO, invoice or quotation covers. */
export const RECORD_PARTS = ['all', 'hardware', 'installation'] as const;
export const COMMERCIAL_KINDS = [
  'client_quote',
  'client_po',
  'dpia',
  'client_invoice',
  'price_list',
] as const;
export const commercialRecord = pgTable('commercial_record', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  kind: text('kind', { enum: COMMERCIAL_KINDS }).notNull(),
  /** D-45 (0027): all of the work, or hardware / installation only. */
  part: text('part', { enum: RECORD_PARTS }).notNull().default('all'),
  reference: text('reference'),
  status: text('status').notNull(),
  recordDate: date('record_date', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }),
  currency: text('currency'),
  eurAmount: numeric('eur_amount', { precision: 14, scale: 2 }),
  fxRate: numeric('fx_rate', { precision: 14, scale: 6 }),
  fxDate: date('fx_date', { mode: 'string' }),
  fxSource: text('fx_source', { enum: ['manual', 'agent', 'ecb'] }),
  sourceRef: text('source_ref'),
  proposedBy: uuid('proposed_by').notNull(),
  proposedVia: text('proposed_via', { enum: ['web', 'ai'] }).notNull(),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-44 (0026): further stores a commercial record (a batch PO) covers, besides commercialRecord.siteId. */
export const commercialRecordSite = pgTable('commercial_record_site_link', {
  recordId: uuid('record_id').notNull(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-34 N1 (0023): an installer job per site or trip. Internal only. */
export const INSTALLER_JOB_STATUSES = [
  'planned',
  'quoting',
  'approved',
  'scheduled',
  'done',
  'attended_not_ready',
  'cancelled',
] as const;
export const installerJob = pgTable('installer_job', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  partnerId: uuid('partner_id'),
  scope: text('scope', { enum: ['partial', 'full'] }).notNull(),
  sensorCount: integer('sensor_count').notNull(),
  sowVersion: text('sow_version'),
  sowSentOn: date('sow_sent_on', { mode: 'string' }),
  scheduledOn: date('scheduled_on', { mode: 'string' }),
  status: text('status', { enum: INSTALLER_JOB_STATUSES }).notNull().default('planned'),
  outcomeNote: text('outcome_note'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-34 N1 (0023): an installer's quote for a job; original currency + EUR; AI proposals wait for confirmation. */
export const priceProposal = pgTable('price_proposal', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  jobId: uuid('job_id').notNull(),
  partnerId: uuid('partner_id').notNull(),
  sowVersion: text('sow_version'),
  lines: jsonb('lines').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  eurAmount: numeric('eur_amount', { precision: 14, scale: 2 }).notNull(),
  fxRate: numeric('fx_rate', { precision: 14, scale: 6 }).notNull(),
  fxDate: date('fx_date', { mode: 'string' }).notNull(),
  fxSource: text('fx_source', { enum: ['manual', 'agent', 'ecb'] }).notNull(),
  validUntil: date('valid_until', { mode: 'string' }),
  sourceKind: text('source_kind', { enum: ['mail', 'pdf', 'xlsx', 'whatsapp', 'manual'] }).notNull(),
  sourceRef: text('source_ref'),
  proposedBy: uuid('proposed_by').notNull(),
  proposedVia: text('proposed_via', { enum: ['web', 'ai'] }).notNull(),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-34 N1 (0023): the CEO's approval of a job's chosen quote (P-11), recorded by a person; one active per job. */
export const quoteApproval = pgTable('quote_approval', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  jobId: uuid('job_id').notNull(),
  proposalId: uuid('proposal_id').notNull(),
  approvalRef: text('approval_ref').notNull(),
  approvedOn: date('approved_on', { mode: 'string' }).notNull(),
  singleQuoteReason: text('single_quote_reason'),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-40 (0024): client quotation settings per client × country; entered by a director. Internal only. */
export const clientQuoteConfig = pgTable('client_quote_config', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  currency: text('currency').notNull(),
  hourlyRate: numeric('hourly_rate', { precision: 14, scale: 2 }).notNull(),
  taxMode: text('tax_mode', { enum: ['reverse_charge', 'ddp_local_vat'] }).notNull(),
  vatRate: numeric('vat_rate', { precision: 5, scale: 2 }),
  seller: jsonb('seller').notNull(),
  buyer: jsonb('buyer').notNull(),
  bank: jsonb('bank').notNull(),
  terms: jsonb('terms').notNull(),
  numberPrefix: text('number_prefix').notNull(),
  /** D-63 (0043): the client's installation time standard; defaults are D-40 / D-42. */
  hoursPerSensorPartial: numeric('hours_per_sensor_partial', { precision: 4, scale: 1 })
    .notNull()
    .default('1'),
  hoursPerSensorFull: numeric('hours_per_sensor_full', { precision: 4, scale: 1 }).notNull().default('2'),
  hoursPerStore: numeric('hours_per_store', { precision: 4, scale: 1 }).notNull().default('2'),
  countedModels: jsonb('counted_models')
    .$type<string[]>()
    .notNull()
    .default(['G6', 'G6S', 'G6H', 'G6 WiFi', 'G6S WiFi', 'B1']),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-63 (0043): a store's own pricing — rate, hours, devices — planned or as installed; versioned, with a reason. */
export const sitePricing = pgTable('site_pricing', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  basis: text('basis', { enum: ['planned', 'actual'] }).notNull(),
  hourlyRate: numeric('hourly_rate', { precision: 14, scale: 2 }),
  hours: numeric('hours', { precision: 8, scale: 1 }),
  devices: jsonb('devices').$type<{ model: string; count: number }[]>(),
  reason: text('reason').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-40 (0024): a sensor model's price for a client. */
export const sensorPrice = pgTable('sensor_price', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  model: text('model').notNull(),
  unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-40 (0024): a client quotation drafted by OCS; a person sends it and records that. */
export const clientQuotation = pgTable('client_quotation', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  /** D-45 (0027): all of the work, or hardware / installation only. */
  part: text('part', { enum: RECORD_PARTS }).notNull().default('all'),
  configId: uuid('config_id').notNull(),
  number: text('number').notNull().unique(),
  title: text('title').notNull(),
  issueDate: date('issue_date', { mode: 'string' }).notNull(),
  lines: jsonb('lines').notNull(),
  standardHours: numeric('standard_hours', { precision: 8, scale: 1 }).notNull(),
  quotedHours: numeric('quoted_hours', { precision: 8, scale: 1 }).notNull(),
  hoursReason: text('hours_reason'),
  currency: text('currency').notNull(),
  subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull(),
  taxMode: text('tax_mode', { enum: ['reverse_charge', 'ddp_local_vat'] }).notNull(),
  vatAmount: numeric('vat_amount', { precision: 14, scale: 2 }).notNull(),
  total: numeric('total', { precision: 14, scale: 2 }).notNull(),
  status: text('status', { enum: ['draft', 'sent'] })
    .notNull()
    .default('draft'),
  sentBy: uuid('sent_by'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-40 (0024): the stores a quotation covers, with sensors and scope for the time standard. */
export const clientQuotationSite = pgTable(
  'client_quotation_site',
  {
    quotationId: uuid('quotation_id').notNull(),
    clientId: uuid('client_id').notNull(),
    siteId: uuid('site_id').notNull(),
    sensorCount: integer('sensor_count').notNull(),
    scope: text('scope', { enum: ['partial', 'full'] }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.quotationId, t.siteId] })],
);

/** D-43 (0025): a store's planned devices from the proposal (model × count), versioned; one active per store. */
export const siteProposal = pgTable('site_proposal', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  version: integer('version').notNull(),
  items: jsonb('items').notNull(),
  proposalRef: text('proposal_ref').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-45 (0027): a DPIA or LPA approved once for a client's country; covers every store there. Internal only. */
export const countryCompliance = pgTable('country_compliance', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  kind: text('kind', { enum: ['dpia', 'lpa'] }).notNull(),
  status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull(),
  reference: text('reference'),
  recordDate: date('record_date', { mode: 'string' }).notNull(),
  sourceRef: text('source_ref'),
  proposedBy: uuid('proposed_by').notNull(),
  proposedVia: text('proposed_via', { enum: ['web', 'ai'] }).notNull(),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** MI-1 (0028, D-37): Market Input form templates — base (no client) or a client's, by programme or country. */
export const formTemplate = pgTable('form_template', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id'),
  programmeId: uuid('programme_id'),
  countryCode: text('country_code'),
  name: text('name').notNull(),
  version: integer('version').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

export const FORM_FIELD_TYPES = [
  'text',
  'email',
  'date',
  'date_window',
  'number',
  'enum',
  'yes_no_tbc',
  'attachment_slot',
  'checklist_item',
] as const;
export const FORM_REQUIREMENTS = ['required', 'optional', 'conditional'] as const;

/** MI-1 (0028): one field of a template (rows, not jsonb — Vlad, 28 Nov). */
export const formField = pgTable('form_field', {
  id: uuid('id').primaryKey(),
  templateId: uuid('template_id').notNull(),
  key: text('key').notNull(),
  section: text('section').notNull(),
  sortOrder: integer('sort_order').notNull(),
  labelEn: text('label_en').notNull(),
  labelZh: text('label_zh').notNull(),
  type: text('type', { enum: FORM_FIELD_TYPES }).notNull(),
  requirement: text('requirement', { enum: FORM_REQUIREMENTS }).notNull(),
  answeredBy: text('answered_by', { enum: ['market', 'vionvision'] }).notNull(),
  options: jsonb('options'),
  condition: jsonb('condition'),
  guidanceEn: text('guidance_en'),
  guidanceZh: text('guidance_zh'),
  dueOffset: text('due_offset', { enum: ['d_minus_20', 'd_minus_2', 'before_calibration'] }),
  /** 0056 (D-72): an added item shows only for its client, country or store; null = the template's own field. */
  clientId: uuid('client_id'),
  countryCode: text('country_code'),
  siteId: uuid('site_id'),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** MI-1 (0028): per client × country batch (no site) or per store — a field off, on, or with another requirement. */
export const formFieldOverride = pgTable('form_field_override', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  /** Null (0056): every country of the client. */
  countryCode: text('country_code'),
  siteId: uuid('site_id'),
  fieldId: uuid('field_id').notNull(),
  action: text('action', { enum: ['disable', 'enable', 'change'] }).notNull(),
  requirement: text('requirement', { enum: FORM_REQUIREMENTS }),
  reason: text('reason').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

export const FORM_REQUEST_STATUSES = [
  'not_started',
  'in_progress',
  'ready',
  'submitted',
  'reviewed',
  'returned',
  'changed_review_needed',
] as const;

/** MI-1 (0028): one form request per store and template version. */
export const formRequest = pgTable('form_request', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  templateId: uuid('template_id').notNull(),
  dueOn: date('due_on', { mode: 'string' }),
  status: text('status', { enum: FORM_REQUEST_STATUSES }).notNull().default('not_started'),
  currentRevision: integer('current_revision').notNull().default(0),
  /** MI-6 (0063): when Vionvision last accepted the form; null = never. */
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** MI-1 (0028): an answer; a newer one supersedes it, never overwrites. */
export const formAnswer = pgTable('form_answer', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  requestId: uuid('request_id').notNull(),
  fieldId: uuid('field_id').notNull(),
  value: jsonb('value').notNull(),
  answeredBy: uuid('answered_by').notNull(),
  answeredVia: text('answered_via', { enum: ['link', 'excel', 'agent', 'staff'] }).notNull(),
  answeredAt: timestamp('answered_at', { withTimezone: true }).notNull().defaultNow(),
  supersededAt: timestamp('superseded_at', { withTimezone: true }),
});

/** MI-1 (0028): per field, "Comment from market" / "Comment from Vionvision". */
export const formComment = pgTable('form_comment', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  requestId: uuid('request_id').notNull(),
  fieldId: uuid('field_id').notNull(),
  side: text('side', { enum: ['market', 'vionvision'] }).notNull(),
  body: text('body').notNull(),
  authorId: uuid('author_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

export const FILE_OWNER_TYPES = [
  'site_proposal',
  'commercial_record',
  'client_quotation',
  'country_compliance',
  'form_request',
  'form_answer',
  'drawing',
  'other',
  'installer_document',
  'device_record',
  'installer_job',
] as const;

/**
 * D-46 (0029): a file in EU object storage (never inline) and/or in DingTalk Drive (uploaded, or found by the audit of
 * existing folders), with hash and version; confirmed by a person before it goes to DingTalk.
 */
export const storedFile = pgTable('stored_file', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id'),
  ownerType: text('owner_type', { enum: FILE_OWNER_TYPES }).notNull(),
  ownerId: uuid('owner_id'),
  sopFolder: text('sop_folder').notNull(),
  objectKey: text('object_key').unique(),
  dingtalkSpaceId: text('dingtalk_space_id'),
  dingtalkDentryId: text('dingtalk_dentry_id').unique(),
  dingtalkUrl: text('dingtalk_url'),
  sha256: text('sha256'),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  mimeType: text('mime_type').notNull(),
  originalName: text('original_name').notNull(),
  version: integer('version').notNull().default(1),
  supersedesId: uuid('supersedes_id'),
  uploadedBy: uuid('uploaded_by').notNull(),
  uploadedVia: text('uploaded_via', {
    enum: ['web', 'ai', 'market_link', 'mail', 'dingtalk_audit', 'partner'],
  }).notNull(),
  sourceRef: text('source_ref'),
  /** 0061 (MI-5): the question of the form the file answers. */
  fieldId: uuid('field_id'),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-46 (0029): one upload of a confirmed file into its DingTalk project folder; the worker retries. */
export const dingtalkUpload = pgTable('dingtalk_upload', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  fileId: uuid('file_id').notNull().unique(),
  status: text('status', { enum: ['pending', 'uploaded', 'failed'] })
    .notNull()
    .default('pending'),
  requestedBy: uuid('requested_by').notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
  folderPath: text('folder_path'),
  dentryId: text('dentry_id'),
  dentryVersion: text('dentry_version'),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }),
});

/** D-97 (0093): the cached copy of a file that is in DingTalk: last use, last read-back, and since when it is off the server. */
export const fileCopy = pgTable('file_copy', {
  fileId: uuid('file_id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  checkState: text('check_state', { enum: ['same', 'changed', 'damaged', 'gone'] }),
  removedAt: timestamp('removed_at', { withTimezone: true }),
  removedSha256: text('removed_sha256'),
});

/** MI-2 (0033, D-37): a frozen submission of a store's form — answers, who, when, changed fields. Never updated. */
export const formRevision = pgTable('form_revision', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  requestId: uuid('request_id').notNull(),
  revision: integer('revision').notNull(),
  answers: jsonb('answers').notNull(),
  changedFields: jsonb('changed_fields').notNull().default([]),
  submittedBy: uuid('submitted_by').notNull(),
  submittedVia: text('submitted_via', { enum: ['link', 'excel', 'agent', 'staff'] }).notNull(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * D-56 (2) (0039): an AI agent's answer on a store's form, a proposal until a person accepts it (it then becomes the
 * current answer, answer_id) or rejects it with a reason. Kept as history; only the decision is ever updated. Internal.
 */
export const formAnswerProposal = pgTable('form_answer_proposal', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  requestId: uuid('request_id').notNull(),
  fieldId: uuid('field_id').notNull(),
  value: jsonb('value').notNull(),
  sourceMessage: text('source_message').notNull(),
  agent: text('agent').notNull(),
  proposedBy: uuid('proposed_by').notNull(),
  proposedAt: timestamp('proposed_at', { withTimezone: true }).notNull().defaultNow(),
  decision: text('decision', { enum: ['accepted', 'rejected'] }),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  rejectReason: text('reject_reason'),
  answerId: uuid('answer_id'),
});

/** E12 AC7, R25 (0032): an installer's invoice for a job, checked before the payment request. Internal only. */
export const supplierInvoice = pgTable('supplier_invoice', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  jobId: uuid('job_id').notNull(),
  partnerId: uuid('partner_id').notNull(),
  reference: text('reference').notNull(),
  invoiceDate: date('invoice_date', { mode: 'string' }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  eurAmount: numeric('eur_amount', { precision: 14, scale: 2 }).notNull(),
  fxRate: numeric('fx_rate', { precision: 14, scale: 6 }).notNull(),
  fxDate: date('fx_date', { mode: 'string' }).notNull(),
  fxSource: text('fx_source', { enum: ['manual', 'agent', 'ecb'] }).notNull(),
  status: text('status', { enum: ['received', 'checked', 'disputed', 'payment_requested'] })
    .notNull()
    .default('received'),
  checkNote: text('check_note'),
  paymentRef: text('payment_ref'),
  sourceRef: text('source_ref'),
  proposedBy: uuid('proposed_by').notNull(),
  proposedVia: text('proposed_via', { enum: ['web', 'ai'] }).notNull(),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-34 C8, R33 (0031): a staff member flagged as leaving, and who takes over. Internal only. */
export const staffLeaver = pgTable('staff_leaver', {
  userId: uuid('user_id').primaryKey(),
  leftOn: date('left_on', { mode: 'string' }).notNull(),
  successorId: uuid('successor_id'),
  handoverNote: text('handover_note'),
  flaggedBy: uuid('flagged_by').notNull(),
  flaggedAt: timestamp('flagged_at', { withTimezone: true }).notNull().defaultNow(),
  withdrawnAt: timestamp('withdrawn_at', { withTimezone: true }),
});

/** E9 AC1 (0035): a staff member's DingTalk identity for work notices; one live link per DingTalk account. */
export const staffDingtalk = pgTable('staff_dingtalk', {
  userId: uuid('user_id').primaryKey(),
  dingtalkUserId: text('dingtalk_user_id').notNull(),
  unionId: text('union_id'),
  linkedBy: uuid('linked_by').notNull(),
  linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
  unlinkedAt: timestamp('unlinked_at', { withTimezone: true }),
});

export const SHIPMENT_STATUSES = [
  'planned',
  'in_transit',
  'customs_hold',
  'delivered',
  'returned',
  'lost',
] as const;

/** E14 (0034, D-34 N3): a shipment for one store or a batch; R2 and R28 read it. Internal only. */
export const shipment = pgTable('shipment', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  carrier: text('carrier').notNull(),
  awb: text('awb').notNull(),
  declaredAmount: numeric('declared_amount', { precision: 14, scale: 2 }),
  declaredCurrency: text('declared_currency'),
  consignee: text('consignee').notNull(),
  /** 0066 (I11): why the goods are sent. */
  purpose: text('purpose', { enum: ['installation', 'spares', 'replacement'] })
    .notNull()
    .default('installation'),
  status: text('status', { enum: SHIPMENT_STATUSES }).notNull().default('planned'),
  eta: date('eta', { mode: 'string' }),
  deliveredOn: date('delivered_on', { mode: 'string' }),
  customsIssue: text('customs_issue'),
  statusSource: text('status_source', { enum: ['manual', 'mail', 'tracking'] }),
  statusAt: timestamp('status_at', { withTimezone: true }),
  sourceRef: text('source_ref'),
  proposedBy: uuid('proposed_by').notNull(),
  proposedVia: text('proposed_via', { enum: ['web', 'ai'] }).notNull(),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** E14 (0034): a store a shipment serves and, by SN, a device in it. */
export const shipmentItem = pgTable('shipment_item', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  shipmentId: uuid('shipment_id').notNull(),
  /** 0078 (D-81): empty for a device of the whole shipment, until it is installed at one of its stores. */
  siteId: uuid('site_id'),
  sn: text('sn'),
  /** 0075 (D-77): the device ID of the platform, linked by the list that pairs it with the SN. */
  deviceId: text('device_id'),
  model: text('model'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** E14 (0034): the code printed on a sensor or its box, mapped to the SN the device reports. Internal only. */
export const deviceCode = pgTable('device_code', {
  /** D-77: the device ID of the platform; the column keeps the name of 0034. */
  deviceId: text('label_code').notNull(),
  sn: text('sn').notNull(),
  model: text('model'),
  /** 0075 (D-77): from the factory list, as AA:BB:CC:DD:EE:FF. */
  mac: text('mac'),
  source: text('source', { enum: ['factory_list', 'manual', 'scan'] }).notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

export const DEVICE_MOVE_PURPOSES = [
  'warehouse_in',
  'shipment',
  'installer_issue',
  'installation',
  'replacement_out',
  'replacement_in',
  'return',
] as const;

/** E14 (0034): every scan or move of a device; the latest row says where it is now. Internal only. */
export const deviceMovement = pgTable('device_movement', {
  id: uuid('id').primaryKey(),
  sn: text('sn').notNull(),
  scannedCode: text('scanned_code'),
  purpose: text('purpose', { enum: DEVICE_MOVE_PURPOSES }).notNull(),
  clientId: uuid('client_id'),
  siteId: uuid('site_id'),
  shipmentId: uuid('shipment_id'),
  pointId: uuid('point_id'),
  note: text('note'),
  recordedBy: uuid('recorded_by').notNull(),
  recordedVia: text('recorded_via', { enum: ['scan', 'web', 'import', 'ai'] }).notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

/** E6 (0037): a case CS-nnnn — the client's problem, one thread to the fix (domain/case-rules.md, D-03, D-52). */
// prettier-ignore
export const CASE_TYPES = ['bug', 'data', 'feature', 'configuration', 'hardware', 'network', 'infrastructure', 'question', 'security', 'complaint'] as const;
// prettier-ignore
export const CASE_STATUSES = ['new', 'triaged', 'in_progress', 'waiting', 'fix_ready', 'verifying', 'resolved', 'closed'] as const;
export const supportCase = pgTable('support_case', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  number: integer('number')
    .notNull()
    .default(sql`nextval('support_case_no')`),
  siteId: uuid('site_id'),
  type: text('type', { enum: CASE_TYPES }).notNull(),
  priority: text('priority', { enum: ['P0', 'P1', 'P2'] }).notNull(),
  ownerId: uuid('owner_id').notNull(),
  status: text('status', { enum: CASE_STATUSES }).notNull().default('new'),
  waitingOn: text('waiting_on', { enum: ['client', 'partner', 'other_team'] }),
  title: text('title').notNull(),
  clientTitle: text('client_title'),
  description: text('description'),
  firmwareVersion: text('firmware_version'),
  algorithmVersion: text('algorithm_version'),
  windowFrom: timestamp('window_from', { withTimezone: true }),
  windowTo: timestamp('window_to', { withTimezone: true }),
  evidence: text('evidence'),
  committedClientDate: date('committed_client_date', { mode: 'string' }),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  rootCause: text('root_cause'),
  category: text('category'),
  fixType: text('fix_type', { enum: ['release', 'configuration', 'on_site', 'client_side', 'no_change'] }),
  linkedChange: text('linked_change'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  externalRef: text('external_ref'),
  sourceKind: text('source_kind', {
    enum: ['manual', 'mail', 'dingtalk', 'portal', 'ticket_sync'],
  }).notNull(),
  sourceRef: text('source_ref'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** E6 (0037): a device a case is about, by SN. */
export const caseDevice = pgTable('case_device', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  caseId: uuid('case_id').notNull(),
  sn: text('sn').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** E6 AC2 (0037): a team's task under a case; internal only. */
export const WORK_ITEM_TEAMS = ['ALG', 'PLT', 'FW', 'DEL', 'TST'] as const;
// prettier-ignore
export const WORK_ITEM_STATUSES = ['open', 'accepted', 'in_progress', 'in_review', 'done', 'needs_info', 'rejected'] as const;
export const workItem = pgTable('work_item', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  caseId: uuid('case_id').notNull(),
  team: text('team', { enum: WORK_ITEM_TEAMS }).notNull(),
  number: integer('number')
    .notNull()
    .default(sql`nextval('work_item_no')`),
  title: text('title').notNull(),
  ownerId: uuid('owner_id'),
  status: text('status', { enum: WORK_ITEM_STATUSES }).notNull().default('open'),
  blocking: boolean('blocking').notNull().default(true),
  eta: date('eta', { mode: 'string' }),
  rejectReason: text('reject_reason'),
  externalRef: text('external_ref'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** E6 AC2 (0037): every ETA a work item had, with who and why. */
export const workItemEta = pgTable('work_item_eta', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  workItemId: uuid('work_item_id').notNull(),
  eta: date('eta', { mode: 'string' }).notNull(),
  reason: text('reason'),
  setBy: uuid('set_by').notNull(),
  setAt: timestamp('set_at', { withTimezone: true }).notNull().defaultNow(),
});

/** D-53 (0038): a comment in a case thread; `client` comments are shown to the client. Archive, never delete. */
export const caseComment = pgTable('case_comment', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  caseId: uuid('case_id').notNull(),
  authorId: uuid('author_id').notNull(),
  authorKind: text('author_kind', { enum: ['staff', 'client', 'ticket_sync'] }).notNull(),
  teamLabel: text('team_label', { enum: ['delivery', 'platform', 'algorithms', 'firmware', 'testing'] }),
  body: text('body').notNull(),
  audience: text('audience', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  publishedBy: uuid('published_by'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  externalRef: text('external_ref'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-57 (2): project notes — current information on a project; every save is kept in project_note_version. */
export const projectNote = pgTable('project_note', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  body: text('body').notNull(),
  visibility: text('visibility', { enum: ['internal', 'client'] })
    .notNull()
    .default('internal'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid('updated_by').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-57 (2): every save of a project note, the first included. Append only, staff only. */
export const projectNoteVersion = pgTable('project_note_version', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  noteId: uuid('note_id').notNull(),
  body: text('body').notNull(),
  visibility: text('visibility', { enum: ['internal', 'client'] }).notNull(),
  editedBy: uuid('edited_by').notNull(),
  editedAt: timestamp('edited_at', { withTimezone: true }).notNull().defaultNow(),
});

/** D-57 (3): a feed item a person hid from the client; lifted, never deleted. */
export const feedClientHide = pgTable('feed_client_hide', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  itemKind: text('item_kind').notNull(),
  itemId: uuid('item_id').notNull(),
  reason: text('reason'),
  hiddenBy: uuid('hidden_by').notNull(),
  hiddenAt: timestamp('hidden_at', { withTimezone: true }).notNull().defaultNow(),
  liftedBy: uuid('lifted_by'),
  liftedAt: timestamp('lifted_at', { withTimezone: true }),
});

/** D-58: an AI agent's proposal for a command that would otherwise write a live record (trust level 1). */
export const AI_PROPOSAL_SOURCES = [
  'mail',
  'whatsapp',
  'dingtalk',
  'minutes',
  'kb_file',
  'chat',
  'form',
] as const;
export const aiProposal = pgTable('ai_proposal', {
  id: uuid('id').primaryKey(),
  /** Null (0077): about no client, such as a list of device codes. */
  clientId: uuid('client_id'),
  siteId: uuid('site_id'),
  /** 0076: any command name; the ones that may run are listed in core/work/proposal-targets.ts. */
  targetCommand: text('target_command').notNull(),
  input: jsonb('input').notNull(),
  sourceKind: text('source_kind', { enum: AI_PROPOSAL_SOURCES }).notNull(),
  sourceRef: text('source_ref').notNull(),
  sourceLabel: text('source_label'),
  dedupeKey: text('dedupe_key').notNull(),
  agent: text('agent').notNull(),
  proposedBy: uuid('proposed_by').notNull(),
  proposedAt: timestamp('proposed_at', { withTimezone: true }).notNull().defaultNow(),
  status: text('status', { enum: ['open', 'accepted', 'edited', 'rejected'] })
    .notNull()
    .default('open'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  rejectReason: text('reject_reason'),
  resultId: uuid('result_id'),
});

/** D-65 (0046): a ticket of the platform team's ticket centre. Internal only; no contact details. */
export const platformTicket = pgTable('platform_ticket', {
  id: uuid('id').primaryKey(),
  center: text('center', { enum: ['eu'] }).notNull(),
  externalId: text('external_id').notNull(),
  clientId: uuid('client_id'),
  title: text('title').notNull(),
  description: text('description'),
  category: text('category'),
  priority: text('priority'),
  status: text('status').notNull(),
  platformName: text('platform_name'),
  accountName: text('account_name'),
  storeRef: text('store_ref'),
  storeName: text('store_name'),
  storeCode: text('store_code'),
  deviceSn: text('device_sn'),
  handlerName: text('handler_name'),
  reopenCount: integer('reopen_count').notNull().default(0),
  deadline: timestamp('deadline', { withTimezone: true }),
  ticketCreatedAt: timestamp('ticket_created_at', { withTimezone: true }).notNull(),
  ticketResolvedAt: timestamp('ticket_resolved_at', { withTimezone: true }),
  ticketClosedAt: timestamp('ticket_closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-65 (0046): the projects or whole countries (site_id empty) a ticket concerns. Set by a person. */
export const platformTicketLink = pgTable('platform_ticket_link', {
  id: uuid('id').primaryKey(),
  ticketId: uuid('ticket_id').notNull(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  siteId: uuid('site_id'),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
  activeClientId: uuid('active_client_id').generatedAlwaysAs(
    sql`CASE WHEN archived_at IS NULL THEN client_id END`,
  ),
});

/** D-65 (3) (0053): a comment a person writes on a ticket; stored before it is sent, sent once. Internal. */
export const platformTicketMessage = pgTable('platform_ticket_message', {
  id: uuid('id').primaryKey(),
  ticketId: uuid('ticket_id').notNull(),
  clientId: uuid('client_id').notNull(),
  body: text('body').notNull(),
  status: text('status', { enum: ['queued', 'sending', 'sent', 'failed', 'unclear'] }).notNull(),
  error: text('error'),
  writtenBy: uuid('written_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  attemptedAt: timestamp('attempted_at', { withTimezone: true }),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-65 (0046): last full read and last failure per ticket centre. */
export const platformTicketSync = pgTable('platform_ticket_sync', {
  center: text('center', { enum: ['eu'] }).primaryKey(),
  lastOkAt: timestamp('last_ok_at', { withTimezone: true }),
  failedAt: timestamp('failed_at', { withTimezone: true }),
  error: text('error'),
});

/** D-66 (0047): an installer's quote (plan) or invoice (fact) for one client × country and several stores. Internal. */
export const installerDocument = pgTable('installer_document', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  partnerId: uuid('partner_id').notNull(),
  kind: text('kind', { enum: ['quote', 'invoice'] }).notNull(),
  reference: text('reference').notNull(),
  documentDate: date('document_date', { mode: 'string' }).notNull(),
  quoteId: uuid('quote_id'),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  eurAmount: numeric('eur_amount', { precision: 14, scale: 2 }).notNull(),
  fxRate: numeric('fx_rate', { precision: 14, scale: 6 }).notNull(),
  fxDate: date('fx_date', { mode: 'string' }).notNull(),
  fxSource: text('fx_source', { enum: ['manual', 'agent', 'ecb'] }).notNull(),
  status: text('status', { enum: ['received', 'checked', 'disputed', 'payment_requested'] }),
  checkNote: text('check_note'),
  paymentRef: text('payment_ref'),
  sourceRef: text('source_ref'),
  proposedBy: uuid('proposed_by').notNull(),
  proposedVia: text('proposed_via', { enum: ['web', 'ai'] }).notNull(),
  confirmedBy: uuid('confirmed_by'),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-66 (0047): a store an installer document covers, and what happened there. */
export const installerDocumentSite = pgTable(
  'installer_document_site',
  {
    documentId: uuid('document_id').notNull(),
    clientId: uuid('client_id').notNull(),
    siteId: uuid('site_id').notNull(),
    outcome: text('outcome', { enum: ['done', 'skipped', 'partial'] }),
  },
  (t) => [primaryKey({ columns: [t.documentId, t.siteId] })],
);

/** D-66 (0047): a line of an installer document; no store = common, split equally over the document's stores. */
export const installerDocumentLine = pgTable('installer_document_line', {
  id: uuid('id').primaryKey(),
  documentId: uuid('document_id').notNull(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id'),
  kind: text('kind', { enum: ['unit', 'hour', 'travel', 'wasted_visit', 'extra', 'deduction'] }).notNull(),
  description: text('description').notNull(),
  quantity: numeric('quantity', { precision: 12, scale: 2 }).notNull(),
  unitPrice: numeric('unit_price', { precision: 14, scale: 2 }).notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  position: integer('position').notNull(),
});

/** I6 (0065, D-58): a role somebody holds in a client's system; never a password. Internal only. */
export const systemAccess = pgTable('system_access', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  system: text('system').notNull(),
  role: text('role').notNull(),
  holderId: uuid('holder_id').notNull(),
  grantedOn: date('granted_on', { mode: 'string' }).notNull(),
  expiresOn: date('expires_on', { mode: 'string' }),
  note: text('note'),
  revokedOn: date('revoked_on', { mode: 'string' }),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** I12 (0065, D-58): a question somebody has to decide. Internal only. */
export const decisionRequest = pgTable('decision_request', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id'),
  siteId: uuid('site_id'),
  question: text('question').notNull(),
  context: text('context'),
  options: jsonb('options').$type<string[]>().notNull(),
  deciderId: uuid('decider_id').notNull(),
  due: date('due', { mode: 'string' }).notNull(),
  status: text('status', { enum: ['open', 'decided', 'withdrawn'] })
    .notNull()
    .default('open'),
  answer: text('answer'),
  reason: text('reason'),
  closedBy: uuid('closed_by'),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  askedBy: uuid('asked_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** I1 (0065, D-58): the terms agreed with a supplier, one active version. Internal only. */
export const supplierTerms = pgTable('supplier_terms', {
  id: uuid('id').primaryKey(),
  partnerId: uuid('partner_id').notNull(),
  currency: text('currency').notNull(),
  creditLimit: numeric('credit_limit', { precision: 14, scale: 2 }),
  paymentDays: integer('payment_days'),
  advancePercent: numeric('advance_percent', { precision: 5, scale: 2 }),
  cancellationRule: text('cancellation_rule'),
  standbyRule: text('standby_rule'),
  validFrom: date('valid_from', { mode: 'string' }).notNull(),
  sourceRef: text('source_ref'),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** I2 (0068, D-58): work an installer bills outside its approved quote, who pays and the approval. Internal only. */
export const CHANGE_KINDS = ['extra_day', 'extra_visit', 'cancellation', 'scope', 'other'] as const;
export const CHANGE_PAYERS = ['vionvision', 'client', 'installer'] as const;
export const installerChange = pgTable('installer_change', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  partnerId: uuid('partner_id').notNull(),
  kind: text('kind', { enum: CHANGE_KINDS }).notNull(),
  description: text('description').notNull(),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull(),
  fxRate: numeric('fx_rate', { precision: 14, scale: 6 }).notNull(),
  fxDate: date('fx_date', { mode: 'string' }).notNull(),
  eurAmount: numeric('eur_amount', { precision: 14, scale: 2 }).notNull(),
  reason: text('reason').notNull(),
  sourceRef: text('source_ref'),
  recordedBy: uuid('recorded_by').notNull(),
  recordedVia: text('recorded_via', { enum: ['web', 'ai'] }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  status: text('status', { enum: ['open', 'approved', 'refused'] })
    .notNull()
    .default('open'),
  payer: text('payer', { enum: CHANGE_PAYERS }),
  decisionRef: text('decision_ref'),
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

export const CAPABILITY_STATUSES = ['available', 'beta', 'roadmap', 'not_possible'] as const;
/** Capability matrix (0071, D-34 C9): the answer in force to "can we?", one per question (R21). No client data; internal only. */
export const capability = pgTable('capability', {
  id: uuid('id').primaryKey(),
  feature: text('feature').notNull(),
  model: text('model').notNull(),
  firmware: text('firmware'),
  algorithmVersion: text('algorithm_version'),
  countryCode: text('country_code'),
  status: text('status', { enum: CAPABILITY_STATUSES }).notNull(),
  note: text('note'),
  evidence: text('evidence').notNull(),
  ownerId: uuid('owner_id').notNull(),
  answeredOn: date('answered_on', { mode: 'string' }).notNull(),
  changeReason: text('change_reason'),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** The wiki (0091, D-96): the title in force of an article; its text lives in versions that are never changed. Internal only. */
export const wikiArticle = pgTable('wiki_article', {
  id: uuid('id').primaryKey(),
  title: text('title').notNull(),
  version: integer('version').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});
export const WIKI_SECTIONS = ['devices', 'platform', 'installation', 'processes', 'countries'] as const;
export const wikiArticleVersion = pgTable(
  'wiki_article_version',
  {
    articleId: uuid('article_id').notNull(),
    version: integer('version').notNull(),
    title: text('title').notNull(),
    section: text('section', { enum: WIKI_SECTIONS }).notNull(),
    deviceModel: text('device_model'),
    body: text('body').notNull(),
    summary: text('summary'),
    savedBy: uuid('saved_by').notNull(),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.version] })],
);
/** 0092 (D-96): a picture an article shows, by its id; added once and never changed. Internal only. */
export const wikiPicture = pgTable('wiki_picture', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  objectKey: text('object_key').notNull(),
  sha256: text('sha256').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  mimeType: text('mime_type', { enum: ['image/jpeg', 'image/png'] }).notNull(),
  addedBy: uuid('added_by').notNull(),
  addedAt: timestamp('added_at', { withTimezone: true }).notNull(),
});

export const LIVE_CHANGE_KINDS = ['firmware', 'configuration', 'remote_command', 'physical'] as const;
export const NOTICE_KINDS = ['notice', 'approval', 'contract'] as const;
export const CHANGE_OUTCOMES = ['succeeded', 'failed', 'rolled_back'] as const;
/** R22 (0070, Change-management SOP): a change to devices live at a store; not made before the client's notice. Internal only. */
export const liveChange = pgTable('live_change', {
  id: uuid('id').primaryKey(),
  groupId: uuid('group_id').notNull(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  kind: text('kind', { enum: LIVE_CHANGE_KINDS }).notNull(),
  description: text('description').notNull(),
  plannedOn: date('planned_on', { mode: 'string' }).notNull(),
  ownerId: uuid('owner_id').notNull(),
  signOffRef: text('sign_off_ref').notNull(),
  rollbackPlan: text('rollback_plan').notNull(),
  createdBy: uuid('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  noticeKind: text('notice_kind', { enum: NOTICE_KINDS }),
  noticeOn: date('notice_on', { mode: 'string' }),
  noticeRef: text('notice_ref'),
  executedOn: date('executed_on', { mode: 'string' }),
  outcome: text('outcome', { enum: CHANGE_OUTCOMES }),
  outcomeRef: text('outcome_ref'),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** R3, R10, R11 (0069): a store's calibration: requested, access opened for some hours, done. Internal only. */
export const calibration = pgTable('calibration', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  requestedOn: date('requested_on', { mode: 'string' }).notNull(),
  requestRef: text('request_ref').notNull(),
  requestedBy: uuid('requested_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  accessFrom: timestamp('access_from', { withTimezone: true }),
  accessUntil: timestamp('access_until', { withTimezone: true }),
  doneOn: date('done_on', { mode: 'string' }),
  result: text('result'),
  doneBy: uuid('done_by'),
  /** D-98 (0095): the shop or area of a large site; with a done one, whether others still have to follow. */
  part: text('part'),
  moreToCome: boolean('more_to_come').notNull().default(false),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-76 (0074): one entry of a device's log, by SN; its photos and files are stored files of the entry. Internal only. */
export const DEVICE_RECORD_KINDS = ['calibration', 'accuracy', 'observation'] as const;
export const deviceRecord = pgTable('device_record', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  sn: text('sn').notNull(),
  kind: text('kind', { enum: DEVICE_RECORD_KINDS }).notNull(),
  happenedAt: timestamp('happened_at', { withTimezone: true }).notNull(),
  note: text('note').notNull(),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** I3 (0065, D-58): a letter of commitment instead of the client PO until a due date. Internal only. */
export const poException = pgTable('po_exception', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  letterRef: text('letter_ref').notNull(),
  poDue: date('po_due', { mode: 'string' }).notNull(),
  requestedBy: uuid('requested_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  approvedBy: uuid('approved_by'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** I8 (0065, D-58): one accuracy test of a counting point, and what a client accepts per metric. Internal only. */
// prettier-ignore
export const ACCURACY_METRICS = ['traffic', 'people_in', 'people_out', 'gender', 'age', 'queue', 'engagement'] as const;
export const accuracyTest = pgTable('accuracy_test', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  /** The sensor; empty when the sheet names only the counting point (0105). */
  sn: text('sn'),
  metric: text('metric', { enum: ACCURACY_METRICS }).notNull(),
  windowFrom: timestamp('window_from', { withTimezone: true }).notNull(),
  windowTo: timestamp('window_to', { withTimezone: true }).notNull(),
  systemCount: integer('system_count').notNull(),
  manualCount: integer('manual_count').notNull(),
  note: text('note'),
  /** 0105 (D-108): the counting point as on the test sheet, the level of the test, and the counts per gender or age. */
  place: text('place'),
  level: text('level', { enum: ['L1', 'L2', 'LD'] }),
  lowTraffic: boolean('low_traffic').notNull().default(false),
  /** Summed with the test of this point before it; otherwise it takes its place. */
  adds: boolean('adds').notNull().default(false),
  classes: jsonb('classes').$type<{ name: string; system: number; manual: number }[]>(),
  caseId: uuid('case_id'),
  testedBy: uuid('tested_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** 0105 (D-108): a counting point that cannot be tested yet, with the reason the client reads. */
export const accuracyPointOut = pgTable('accuracy_point_out', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  place: text('place').notNull(),
  reason: text('reason').notNull(),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});
export const accuracyThreshold = pgTable('accuracy_threshold', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  metric: text('metric', { enum: ACCURACY_METRICS }).notNull(),
  minPercent: numeric('min_percent', { precision: 5, scale: 2 }).notNull(),
  sourceRef: text('source_ref'),
  setBy: uuid('set_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

/** D-59 (0066): what an installer holds — append-only; the balance is the sum per partner and code. Internal only. */
export const STOCK_ENTRY_KINDS = ['in_transit', 'received', 'used', 'adjusted'] as const;
export const partnerStockEntry = pgTable('partner_stock_entry', {
  id: uuid('id').primaryKey(),
  partnerId: uuid('partner_id').notNull(),
  itemCode: text('item_code').notNull(),
  kind: text('kind', { enum: STOCK_ENTRY_KINDS }).notNull(),
  quantity: integer('quantity').notNull(),
  siteId: uuid('site_id'),
  shipmentId: uuid('shipment_id'),
  reason: text('reason'),
  recordedBy: uuid('recorded_by').notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

export const STORE_FACTS = ['sensor_count', 'installation_date'] as const;
export const FACT_SOURCES = ['email', 'file', 'record', 'person'] as const;
/** D-85 (0084): a fact of a store as a source states it, beside the value OCS uses. Only settling updates it. Internal. */
export const storeFact = pgTable('store_fact', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  siteId: uuid('site_id').notNull(),
  fact: text('fact', { enum: STORE_FACTS }).notNull(),
  value: text('value').notNull(),
  /** Which sensors make up the number, null when the source does not say. Type: a catalogue code, or a model without its colour. */
  sensors: jsonb('sensors').$type<readonly { readonly type: string; readonly count: number }[]>(),
  sourceKind: text('source_kind', { enum: FACT_SOURCES }).notNull(),
  sourceRef: text('source_ref').notNull(),
  statedOn: date('stated_on', { mode: 'string' }).notNull(),
  recordedBy: uuid('recorded_by').notNull(),
  recordedVia: text('recorded_via', { enum: ['web', 'ai'] }).notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  settledValue: text('settled_value'),
  /** The value OCS used when it was settled; null: it had none. */
  usedValue: text('used_value'),
  settledBy: uuid('settled_by'),
  settledAt: timestamp('settled_at', { withTimezone: true }),
  settleReason: text('settle_reason'),
});

/** E7 (0085, D-08): an e-mail of the case mailbox, once by its Message-ID; internal only. Dismiss, never delete. */
export const caseMail = pgTable('case_mail', {
  id: uuid('id').primaryKey(),
  messageId: text('message_id').notNull(),
  threadId: text('thread_id').notNull(),
  direction: text('direction', { enum: ['in', 'out'] }).notNull(),
  fromAddress: text('from_address').notNull(),
  fromName: text('from_name'),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  attachmentNames: text('attachment_names').array().notNull().default([]),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  state: text('state', { enum: ['inbox', 'linked', 'dismissed'] })
    .notNull()
    .default('inbox'),
  clientId: uuid('client_id'),
  caseId: uuid('case_id'),
  /** Null while linked by itself, by its tag or its thread. */
  decidedBy: uuid('decided_by'),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
  dismissReason: text('dismiss_reason'),
});

/** D-95 (0090): a file of a letter in object storage, by its place among the letter's attachment names. Internal only. */
export const caseMailFile = pgTable('case_mail_file', {
  id: uuid('id').primaryKey(),
  mailId: uuid('mail_id').notNull(),
  position: integer('position').notNull(),
  objectKey: text('object_key').notNull(),
  sha256: text('sha256').notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
  mimeType: text('mime_type').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const NETWORK_PLATFORMS = ['mall', 'store', 'footfall'] as const;
export const NETWORK_PURPOSES = ['data', 'control'] as const;
/** I10 (0086): an address and ports a store's firewall must let the sensors reach. Internal only; never in the code. */
export const networkEndpoint = pgTable('network_endpoint', {
  id: uuid('id').primaryKey(),
  platform: text('platform', { enum: NETWORK_PLATFORMS }).notNull(),
  region: text('region').notNull(),
  purpose: text('purpose', { enum: NETWORK_PURPOSES }).notNull(),
  hosts: text('hosts').array().notNull(),
  ip: inet('ip').notNull(),
  ports: integer('ports').array().notNull(),
  note: text('note'),
  recordedBy: uuid('recorded_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});
/** I10 (0086): the platform and region a client's stores in a country report to. */
export const clientNetwork = pgTable('client_network', {
  id: uuid('id').primaryKey(),
  clientId: uuid('client_id').notNull(),
  countryCode: text('country_code').notNull(),
  platform: text('platform', { enum: NETWORK_PLATFORMS }).notNull(),
  region: text('region').notNull(),
  setBy: uuid('set_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
});

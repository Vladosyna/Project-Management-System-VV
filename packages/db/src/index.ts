// @ocs/db — Drizzle schema, migrations, RLS context [protected].
// Imported only by repositories, core/kernel and packages/testing (lint: ocs/no-db-import).
export { createAuthPool, createDatabase } from './client.ts';
export type { Database, Db, Tx } from './client.ts';
export { inActorTransaction } from './actor-context.ts';
export type { DbActor } from './actor-context.ts';
export { listMigrations, migrateUp, migrateDown } from './migrate.ts';
export type { Migration } from './migrate.ts';
export { actorKinds, agentToken, auditEvent, authUser, invitation, outbox, userRole } from './schema.ts';
export type { ActorKind } from './schema.ts';
// Query helpers, re-exported so every package uses this package's drizzle-orm instance.
export { and, asc, desc, eq, gt, inArray, isNull, isNotNull, notInArray, or, sql } from 'drizzle-orm';
export { client } from './schema.ts';
export { site, installationSchedule, siteInstallationPoint } from './schema.ts';
export { programme } from './schema.ts';
export {
  partner,
  partnerAssignment,
  partnerUser,
  installerCrew,
  installerPage,
  installerReading,
} from './schema.ts';
export { DEVICE_STATUSES, device } from './schema.ts';
export { HANDOVER_CARD_STATUSES, handoverCard, handoverItem } from './schema.ts';
export { conditionalStart, intakeCondition, intakeDecision } from './schema.ts';
export { restrictedNote } from './schema.ts';
export { action } from './schema.ts';
export { comment } from './schema.ts';
export { VISIT_TYPES, visit } from './schema.ts';
export { DEVICE_PLATFORM_STATUSES, deviceChannel, zone } from './schema.ts';
export { firmwareIssue } from './schema.ts';
export { cronEvery, startScheduledJobs } from './queue.ts';
export type { JobScheduler, ScheduledJob } from './queue.ts';
export { dispatchOutbox } from './outbox-dispatch.ts';
export type { DispatchResult, OutboxEvent, OutboxHandler } from './outbox-dispatch.ts';
export { gateTemplate, siteStep } from './schema.ts';
export { intakeDispute } from './schema.ts';
export { COMMERCIAL_KINDS, commercialRecord } from './schema.ts';
export { INSTALLER_JOB_STATUSES, installerJob, priceProposal, quoteApproval } from './schema.ts';
export {
  clientQuotation,
  clientQuotationSite,
  clientQuoteConfig,
  sensorPrice,
  sitePricing,
} from './schema.ts';
export { siteProposal } from './schema.ts';
export { commercialRecordSite } from './schema.ts';
export { handoverOff, warrantyTerm } from './schema.ts';
export { marketCode, marketContributor, marketLink, marketSession, marketStoreProposal } from './schema.ts';
export { countryCompliance, RECORD_PARTS } from './schema.ts';
export {
  formAnswer,
  formComment,
  formField,
  formFieldOverride,
  formRequest,
  formTemplate,
  FORM_FIELD_TYPES,
  FORM_REQUEST_STATUSES,
  FORM_REQUIREMENTS,
} from './schema.ts';
export { dingtalkUpload, FILE_OWNER_TYPES, fileCopy, storedFile } from './schema.ts';
export { shipment, shipmentItem, SHIPMENT_STATUSES } from './schema.ts';
export { DEVICE_MOVE_PURPOSES, deviceCode, deviceMovement } from './schema.ts';
export { formAnswerProposal, formRevision } from './schema.ts';
export { feedClientHide, projectNote, projectNoteVersion } from './schema.ts';
export { AI_PROPOSAL_SOURCES, aiProposal } from './schema.ts';
export {
  CASE_STATUSES,
  CASE_TYPES,
  caseComment,
  caseDevice,
  supportCase,
  WORK_ITEM_STATUSES,
  WORK_ITEM_TEAMS,
  workItem,
  workItemEta,
} from './schema.ts';
export { supplierInvoice } from './schema.ts';
export { staffLeaver } from './schema.ts';
export { staffDingtalk } from './schema.ts';
export { platformTicket, platformTicketLink, platformTicketMessage, platformTicketSync } from './schema.ts';
export { installerDocument, installerDocumentLine, installerDocumentSite } from './schema.ts';
export { decisionRequest, poException, supplierTerms, systemAccess } from './schema.ts';
export { CHANGE_KINDS, CHANGE_PAYERS, installerChange } from './schema.ts';
export { calibration } from './schema.ts';
export { capability, CAPABILITY_STATUSES } from './schema.ts';
export { CHANGE_OUTCOMES, LIVE_CHANGE_KINDS, liveChange, NOTICE_KINDS } from './schema.ts';
export { DEVICE_RECORD_KINDS, deviceRecord } from './schema.ts';
export { ACCURACY_METRICS, accuracyPointOut, accuracyTest, accuracyThreshold } from './schema.ts';
export { partnerStockEntry, STOCK_ENTRY_KINDS } from './schema.ts';
export { FACT_SOURCES, STORE_FACTS, storeFact } from './schema.ts';
export { caseMail, caseMailFile } from './schema.ts';
export { WIKI_SECTIONS, wikiArticle, wikiArticleVersion, wikiPicture } from './schema.ts';
export { clientNetwork, NETWORK_PLATFORMS, NETWORK_PURPOSES, networkEndpoint } from './schema.ts';

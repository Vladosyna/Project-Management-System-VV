// lifecycle repository — the only place in this module that touches tables.
import {
  and,
  asc,
  auditEvent,
  calibration,
  client,
  desc,
  eq,
  formAnswer,
  formField,
  formFieldOverride,
  formRequest,
  formTemplate,
  gateTemplate,
  inArray,
  installationSchedule,
  isNotNull,
  isNull,
  or,
  site,
  siteStep,
  sql,
  storedFile,
  visit,
  storeFact,
  type Tx,
} from '@ocs/db';
import { overrideOf, requirementOf } from '../forms/index.ts';
import { asBaseSteps } from './rules/installation-plan.ts';
import { visitRecordRule } from './rules/visit-record.config.ts';

export { FACT_SOURCES, STORE_FACTS } from '@ocs/db';
export type { Tx };

export async function savedSchedule(tx: Tx, siteId: string) {
  return (await tx.select().from(installationSchedule).where(eq(installationSchedule.siteId, siteId)))[0];
}

export async function reviseSchedule(tx: Tx, siteId: string, revision: string) {
  await tx.update(installationSchedule).set({ revision }).where(eq(installationSchedule.siteId, siteId));
}

export async function saveSchedule(
  tx: Tx,
  siteId: string,
  clientId: string,
  details: Omit<typeof installationSchedule.$inferInsert, 'siteId' | 'clientId'>,
) {
  await tx
    .insert(installationSchedule)
    .values({ siteId, clientId, ...details })
    .onConflictDoUpdate({
      target: installationSchedule.siteId,
      set: details,
    });
}

export async function scheduleSites(tx: Tx, siteId?: string) {
  return tx
    .select({
      siteId: site.id,
      projectId: site.projectId,
      name: site.name,
      countryCode: site.countryCode,
      cityName: site.cityName,
      planned: site.plannedInstallationDate,
      agreedOn: site.installationAgreedOn,
      saved: installationSchedule,
    })
    .from(site)
    .leftJoin(installationSchedule, eq(installationSchedule.siteId, site.id))
    .where(
      and(
        isNull(site.archivedAt),
        // D-69 (3): a store on hold or closed is not on the schedule; its own page still shows its date.
        siteId ? eq(site.id, siteId) : eq(site.status, 'open'),
        or(
          isNotNull(site.plannedInstallationDate),
          isNotNull(installationSchedule.siteId),
          // A store that was never planned here stands on the day it was installed.
          inArray(
            site.id,
            tx
              .select({ id: siteStep.siteId })
              .from(siteStep)
              .where(and(inArray(siteStep.step, ['installed', 'accepted']), isNull(siteStep.archivedAt))),
          ),
        ),
      ),
    )
    .orderBy(site.projectId);
}

/** The active project, locked until the transaction ends, with what the life cycle needs. */
export async function lockActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        programmeId: site.programmeId,
        standard: site.standard,
        countryCode: site.countryCode,
        plannedInstallationDate: site.plannedInstallationDate,
        installationAgreedOn: site.installationAgreedOn,
        gateTemplateId: site.gateTemplateId,
        status: site.status,
      })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
      .for('update')
  )[0];
}

export async function findActiveSite(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        programmeId: site.programmeId,
        countryCode: site.countryCode,
        standard: site.standard,
        plannedInstallationDate: site.plannedInstallationDate,
        installationAgreedOn: site.installationAgreedOn,
        gateTemplateId: site.gateTemplateId,
      })
      .from(site)
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}

export interface SiteFilter {
  readonly clientId?: string | undefined;
  readonly programmeId?: string | undefined;
  readonly countryCode?: string | undefined;
}

/** Active projects (RLS limits them to what the actor may see), by Project ID: the R9 run and the tracker. */
export async function activeSites(tx: Tx, filter: SiteFilter = {}) {
  return tx
    .select({
      id: site.id,
      projectId: site.projectId,
      name: site.name,
      clientId: site.clientId,
      programmeId: site.programmeId,
      countryCode: site.countryCode,
      cityName: site.cityName,
      standard: site.standard,
      plannedInstallationDate: site.plannedInstallationDate,
      installationAgreedOn: site.installationAgreedOn,
      gateTemplateId: site.gateTemplateId,
      status: site.status,
      engineerId: site.engineerId,
      platformStatus: site.platformStatus,
    })
    .from(site)
    .where(
      and(
        isNull(site.archivedAt),
        filter.clientId ? eq(site.clientId, filter.clientId) : undefined,
        filter.programmeId ? eq(site.programmeId, filter.programmeId) : undefined,
        filter.countryCode ? eq(site.countryCode, filter.countryCode) : undefined,
      ),
    )
    .orderBy(site.projectId);
}

/** The active steps of many projects in one read, oldest first. */
export async function activeStepsOf(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  const rows = await tx
    .select({
      siteId: siteStep.siteId,
      step: siteStep.step,
      doneOn: siteStep.doneOn,
      evidence: siteStep.evidence,
      evidenceKind: siteStep.evidenceKind,
      note: siteStep.note,
    })
    .from(siteStep)
    .where(and(inArray(siteStep.siteId, [...siteIds]), isNull(siteStep.archivedAt)))
    .orderBy(siteStep.doneOn);
  return siteIds.flatMap((id) => asBaseSteps(rows.filter((row) => row.siteId === id)));
}

/** The stores with a record of an installation visit (R56). */
export async function sitesWithInstallationVisit(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return new Set<string>();
  const rows = await tx
    .selectDistinct({ siteId: visit.siteId })
    .from(visit)
    .where(
      and(
        inArray(visit.siteId, [...siteIds]),
        eq(visit.type, visitRecordRule.visitType),
        isNull(visit.archivedAt),
      ),
    );
  return new Set(rows.map((r) => r.siteId));
}

export async function activeSteps(tx: Tx, siteId: string) {
  const rows = await tx
    .select({
      id: siteStep.id,
      step: siteStep.step,
      doneOn: siteStep.doneOn,
      actorId: siteStep.actorId,
      evidence: siteStep.evidence,
      evidenceKind: siteStep.evidenceKind,
      note: siteStep.note,
      createdAt: siteStep.createdAt,
    })
    .from(siteStep)
    .where(and(eq(siteStep.siteId, siteId), isNull(siteStep.archivedAt)))
    .orderBy(siteStep.doneOn);
  return asBaseSteps(rows);
}

export async function insertStep(tx: Tx, row: typeof siteStep.$inferInsert): Promise<void> {
  await tx.insert(siteStep).values(row);
}

/** A new date clears the R8 agreement with the market (D-44 (4)); the same date keeps it. */
export async function setPlannedInstallation(
  tx: Tx,
  id: string,
  date: string | null,
  changed: boolean,
): Promise<void> {
  await tx
    .update(site)
    .set({ plannedInstallationDate: date, ...(changed ? { installationAgreedOn: null } : {}) })
    .where(eq(site.id, id));
}
/** R8: the planned date is agreed with the market on this date. */
export async function setInstallationAgreed(tx: Tx, id: string, on: string): Promise<void> {
  await tx.update(site).set({ installationAgreedOn: on }).where(eq(site.id, id));
}

export async function findTemplate(tx: Tx, id: string) {
  return (
    await tx
      .select({ id: gateTemplate.id, name: gateTemplate.name, gates: gateTemplate.gates })
      .from(gateTemplate)
      .where(and(eq(gateTemplate.id, id), isNull(gateTemplate.archivedAt)))
  )[0];
}

type ScopedTemplate = Pick<
  typeof gateTemplate.$inferSelect,
  'id' | 'name' | 'gates' | 'clientId' | 'programmeId' | 'countryCode'
>;

interface TemplateTarget {
  clientId: string;
  programmeId: string | null;
  countryCode: string;
  gateTemplateId: string | null;
}

/**
 * D-32: the template a project takes — its own, else the most specific active scope among programme + country,
 * programme, client + country, client, base + country, base. `active` = the active templates (any client).
 */
export function pickTemplate(active: readonly ScopedTemplate[], project: TemplateTarget) {
  const score = (t: ScopedTemplate) =>
    (t.programmeId ? 4 : 0) + (t.clientId ? 2 : 0) + (t.countryCode ? 1 : 0);
  const best = project.gateTemplateId
    ? active.find((t) => t.id === project.gateTemplateId)
    : active
        .filter(
          (t) =>
            (t.clientId === null || t.clientId === project.clientId) &&
            (t.programmeId === null || t.programmeId === project.programmeId) &&
            (t.countryCode === null || t.countryCode === project.countryCode),
        )
        .sort((a, b) => score(b) - score(a))[0];
  return best ? { id: best.id, name: best.name, gates: best.gates } : undefined;
}

export async function templateFor(tx: Tx, project: TemplateTarget) {
  if (project.gateTemplateId) return findTemplate(tx, project.gateTemplateId);
  const rows = await tx
    .select()
    .from(gateTemplate)
    .where(
      and(
        isNull(gateTemplate.archivedAt),
        or(isNull(gateTemplate.clientId), eq(gateTemplate.clientId, project.clientId)),
      ),
    );
  return pickTemplate(rows, project);
}

export interface GateScope {
  readonly clientId: string | null;
  readonly programmeId: string | null;
  readonly countryCode: string | null;
}

/** The active template of exactly this scope, locked. */
export async function lockScopeTemplate(tx: Tx, scope: GateScope) {
  const eqOrNull = (col: Parameters<typeof eq>[0], v: string | null) =>
    v === null ? isNull(col) : eq(col, v);
  return (
    await tx
      .select({ id: gateTemplate.id, name: gateTemplate.name, gates: gateTemplate.gates })
      .from(gateTemplate)
      .where(
        and(
          isNull(gateTemplate.archivedAt),
          eqOrNull(gateTemplate.clientId, scope.clientId),
          eqOrNull(gateTemplate.programmeId, scope.programmeId),
          eqOrNull(gateTemplate.countryCode, scope.countryCode),
        ),
      )
      .for('update')
  )[0];
}

export async function insertTemplate(tx: Tx, row: typeof gateTemplate.$inferInsert): Promise<void> {
  await tx.insert(gateTemplate).values(row);
}

/** Archive, never delete (SOP-DEL-02). */
export async function archiveTemplate(tx: Tx, id: string, at: Date): Promise<boolean> {
  const done = await tx
    .update(gateTemplate)
    .set({ archivedAt: at })
    .where(and(eq(gateTemplate.id, id), isNull(gateTemplate.archivedAt)))
    .returning({ id: gateTemplate.id });
  return done.length > 0;
}

export async function activeTemplates(tx: Tx) {
  return tx
    .select({
      id: gateTemplate.id,
      clientId: gateTemplate.clientId,
      programmeId: gateTemplate.programmeId,
      countryCode: gateTemplate.countryCode,
      name: gateTemplate.name,
      gates: gateTemplate.gates,
      createdAt: gateTemplate.createdAt,
    })
    .from(gateTemplate)
    .where(isNull(gateTemplate.archivedAt))
    .orderBy(gateTemplate.name);
}

/** E11 AC1: active steps of these projects done or recorded in [from, to), oldest first. */
export async function stepsOfWeek(tx: Tx, siteIds: readonly string[], from: Date, to: Date) {
  if (siteIds.length === 0) return [];
  return tx
    .select({ siteId: siteStep.siteId, step: siteStep.step, doneOn: siteStep.doneOn, at: siteStep.createdAt })
    .from(siteStep)
    .where(
      and(
        inArray(siteStep.siteId, [...siteIds]),
        isNull(siteStep.archivedAt),
        // Done in the week, whenever it was entered, or entered in the week, whenever it was done.
        sql`((${siteStep.createdAt} >= ${from} AND ${siteStep.createdAt} < ${to})
          OR (${siteStep.doneOn} >= ${from.toISOString().slice(0, 10)} AND ${siteStep.doneOn} < ${to.toISOString().slice(0, 10)}))`,
      ),
    )
    .orderBy(asc(siteStep.doneOn), asc(siteStep.createdAt));
}

/** E11 AC1: planned installation dates set or moved for a client in [from, to), from the audit log (oldest first). */
export async function plannedDateChanges(tx: Tx, clientId: string, from: Date, to: Date) {
  return tx
    .select({
      siteId: auditEvent.objectId,
      before: auditEvent.before,
      after: auditEvent.after,
      at: auditEvent.at,
    })
    .from(auditEvent)
    .where(
      and(
        or(
          eq(auditEvent.command, 'lifecycle.installation.plan'),
          and(
            eq(auditEvent.command, 'lifecycle.installationSchedule.save'),
            sql`${auditEvent.after}->>'plannedInstallationDate' IS NOT NULL
              AND ${auditEvent.before}->>'plannedInstallationDate' IS DISTINCT FROM ${auditEvent.after}->>'plannedInstallationDate'`,
          ),
        ),
        eq(auditEvent.clientId, clientId),
        sql`${auditEvent.at} >= ${from} AND ${auditEvent.at} < ${to}`,
      ),
    )
    .orderBy(asc(auditEvent.at));
}

/**
 * R31 (D-34 C3): the D−2 readiness checklist items of the projects' active Market Input requests, each with its
 * current answer and whether an active file is attached to it. Fields switched off by an override (the store's own,
 * else its market's, else its client's; newest wins) are left out. Read in two queries whatever the number of projects.
 */
export async function readinessItemsOf(
  tx: Tx,
  siteIds: readonly string[],
  /** Without a due offset: every checklist item of the store's forms (D-70). */
  item: { readonly type: 'checklist_item'; readonly dueOffset?: 'd_minus_2' },
) {
  if (siteIds.length === 0) return [];
  const rows = await tx
    .select({
      siteId: formRequest.siteId,
      clientId: formRequest.clientId,
      fieldId: formField.id,
      key: formField.key,
      labelEn: formField.labelEn,
      labelZh: formField.labelZh,
      requirement: formField.requirement,
      dueOffset: formField.dueOffset,
      template: formTemplate.name,
      value: formAnswer.value,
      hasFile: sql<boolean>`exists (select 1 from ${storedFile} where ${storedFile.ownerType} = 'form_answer'
        and ${storedFile.ownerId} = ${formAnswer.id} and ${storedFile.archivedAt} is null)
        or exists (select 1 from ${storedFile} where ${storedFile.ownerType} = 'form_request'
        and ${storedFile.ownerId} = ${formRequest.id} and ${storedFile.fieldId} = ${formField.id}
        and ${storedFile.confirmedAt} is not null and ${storedFile.archivedAt} is null)`,
    })
    .from(formRequest)
    .innerJoin(formField, eq(formField.templateId, formRequest.templateId))
    .innerJoin(formTemplate, eq(formTemplate.id, formRequest.templateId))
    .innerJoin(site, eq(site.id, formRequest.siteId))
    .leftJoin(
      formAnswer,
      and(
        eq(formAnswer.requestId, formRequest.id),
        eq(formAnswer.fieldId, formField.id),
        isNull(formAnswer.supersededAt),
      ),
    )
    .where(
      and(
        inArray(formRequest.siteId, [...siteIds]),
        isNull(formRequest.archivedAt),
        isNull(formField.archivedAt),
        eq(formField.type, item.type),
        // D-72: an added item counts only for its client, country or store.
        or(isNull(formField.clientId), eq(formField.clientId, formRequest.clientId)),
        or(isNull(formField.countryCode), eq(formField.countryCode, site.countryCode)),
        or(isNull(formField.siteId), eq(formField.siteId, formRequest.siteId)),
        item.dueOffset ? eq(formField.dueOffset, item.dueOffset) : undefined,
      ),
    )
    .orderBy(formRequest.siteId, formField.sortOrder);
  if (rows.length === 0) return [];
  const overrides = await tx
    .select({
      siteId: formFieldOverride.siteId,
      clientId: formFieldOverride.clientId,
      countryCode: formFieldOverride.countryCode,
      fieldId: formFieldOverride.fieldId,
      action: formFieldOverride.action,
      requirement: formFieldOverride.requirement,
    })
    .from(formFieldOverride)
    .where(
      and(
        inArray(formFieldOverride.fieldId, [...new Set(rows.map((r) => r.fieldId))]),
        isNull(formFieldOverride.archivedAt),
      ),
    )
    .orderBy(desc(formFieldOverride.createdAt));
  const countries = new Map(
    (
      await tx
        .select({ id: site.id, countryCode: site.countryCode })
        .from(site)
        .where(inArray(site.id, [...siteIds]))
    ).map((s) => [s.id, s.countryCode]),
  );
  return rows.flatMap((r) => {
    const mine = overrides.filter(
      (o) =>
        o.clientId === r.clientId && (o.countryCode === null || o.countryCode === countries.get(r.siteId)),
    );
    const requirement = requirementOf(r.requirement, overrideOf(r.fieldId, r.siteId, mine));
    return requirement === null ? [] : [{ ...r, requirement }];
  });
}

/** R43: the go/no-go steps of these projects, archived ones too, and whether they are installed. */
export async function goNoGoSteps(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  return tx
    .select()
    .from(siteStep)
    .where(and(inArray(siteStep.siteId, [...siteIds]), inArray(siteStep.step, ['go_no_go', 'installed'])));
}
export async function archiveStep(tx: Tx, id: string, at: Date): Promise<void> {
  await tx.update(siteStep).set({ archivedAt: at }).where(eq(siteStep.id, id));
}

// R3, R10, R11: a store's calibration.
/** D-98: the site's standard, and whether its client approves every calibration first. */
export async function calibrationSite(tx: Tx, id: string) {
  return (
    await tx
      .select({
        id: site.id,
        clientId: site.clientId,
        standard: site.standard,
        clientApproves: client.calibrationApproval,
      })
      .from(site)
      .innerJoin(client, eq(client.id, site.clientId))
      .where(and(eq(site.id, id), isNull(site.archivedAt)))
  )[0];
}
/** D-98: the clients that approve every calibration first. */
export async function approvingClientIds(tx: Tx): Promise<Set<string>> {
  const rows = await tx.select({ id: client.id }).from(client).where(eq(client.calibrationApproval, true));
  return new Set(rows.map((r) => r.id));
}
/** False when this store, or this part of a large site, already has a running one (index calibration_running). */
export async function insertCalibration(tx: Tx, row: typeof calibration.$inferInsert): Promise<boolean> {
  const added = await tx
    .insert(calibration)
    .values(row)
    .onConflictDoNothing()
    .returning({ id: calibration.id });
  return added.length > 0;
}
export async function runningCalibration(tx: Tx, siteId: string, part?: string) {
  return (
    await tx
      .select()
      .from(calibration)
      .where(
        and(
          eq(calibration.siteId, siteId),
          sql`lower(btrim(coalesce(${calibration.part}, ''))) = ${(part ?? '').trim().toLowerCase()}`,
          isNull(calibration.doneOn),
          isNull(calibration.archivedAt),
        ),
      )
      .for('update')
  )[0];
}
export async function updateCalibration(
  tx: Tx,
  id: string,
  set: Partial<typeof calibration.$inferInsert>,
): Promise<void> {
  await tx.update(calibration).set(set).where(eq(calibration.id, id));
}
/** One store's calibrations, or all of them; newest request first. */
export async function calibrationsOf(tx: Tx, siteId?: string) {
  return tx
    .select()
    .from(calibration)
    .where(and(isNull(calibration.archivedAt), siteId ? eq(calibration.siteId, siteId) : undefined))
    .orderBy(desc(calibration.requestedOn));
}
/** For the alert run: every calibration, the withdrawn ones too, so that their warnings end. */
export async function everyCalibration(tx: Tx) {
  return tx.select().from(calibration);
}

// D-85: what sources state about a store, beside the value OCS uses.
/** False when the same source already states the same value and it is still open (index store_fact_open). */
export async function insertStoreFact(tx: Tx, row: typeof storeFact.$inferInsert): Promise<boolean> {
  const added = await tx.insert(storeFact).values(row).onConflictDoNothing().returning({ id: storeFact.id });
  return added.length > 0;
}
/** Every statement about these stores, settled ones too, by the day it was stated. */
export async function storeFactsOf(tx: Tx, siteIds: readonly string[]) {
  if (siteIds.length === 0) return [];
  return tx
    .select()
    .from(storeFact)
    .where(inArray(storeFact.siteId, [...siteIds]))
    .orderBy(asc(storeFact.statedOn), asc(storeFact.recordedAt));
}
/** The active stores with a statement nobody has settled. */
export async function storesWithOpenFacts(tx: Tx) {
  return tx
    .selectDistinct({
      id: site.id,
      clientId: site.clientId,
      plannedInstallationDate: site.plannedInstallationDate,
    })
    .from(storeFact)
    .innerJoin(site, eq(site.id, storeFact.siteId))
    .where(and(isNull(storeFact.settledAt), isNull(site.archivedAt)));
}
export async function factsSettledSince(tx: Tx, since: Date) {
  return tx
    .select()
    .from(storeFact)
    .where(sql`${storeFact.settledAt} >= ${since.toISOString()}`);
}
export async function settleStoreFacts(
  tx: Tx,
  ids: readonly string[],
  set: Pick<
    typeof storeFact.$inferInsert,
    'settledValue' | 'usedValue' | 'settledBy' | 'settledAt' | 'settleReason'
  >,
): Promise<void> {
  await tx
    .update(storeFact)
    .set(set)
    .where(inArray(storeFact.id, [...ids]));
}

// cases.case.open — E6 AC1 (domain/case-rules.md "Objects"): a case CS-nnnn is one client problem. It names the client
// and, if known, the store and devices (by SN), its type and priority, an accountable delivery owner (active staff)
// and its source. It starts as New and internal; the delivery owner opens it to the client later (case-rules
// "Visibility"). Triage facts may be given now or at triage (AC6).
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import {
  activeClient,
  activeSite,
  CASE_TYPES,
  caseNumber,
  insertCase,
  isActiveStaff,
} from '../repository.ts';

const text = (max: number) => z.string().trim().min(1).max(max);

export const openCase = defineCommand({
  name: 'cases.case.open',
  permission: casesPermissions.openCase,
  input: z.object({
    clientId: z.uuid(),
    siteId: z.uuid().optional(),
    type: z.enum(CASE_TYPES),
    priority: z.enum(['P0', 'P1', 'P2']),
    ownerId: z.uuid(),
    title: text(200),
    clientTitle: text(200).optional(),
    description: z.string().trim().max(10_000).optional(),
    devices: z.array(text(100)).max(200).default([]),
    firmwareVersion: text(100).optional(),
    algorithmVersion: text(100).optional(),
    windowFrom: z.iso.datetime({ offset: true }).optional(),
    windowTo: z.iso.datetime({ offset: true }).optional(),
    evidence: z.string().trim().max(5_000).optional(),
    source: z.object({ kind: z.enum(['manual', 'mail', 'dingtalk', 'portal']), ref: text(500).optional() }),
  }),
  describe: (i) => `Open a case: ${i.title}`,
  handle: async (ctx, i) => {
    if (!(await activeClient(ctx.tx, i.clientId))) throw new NotFound('client', i.clientId);
    if (i.siteId) {
      const store = await activeSite(ctx.tx, i.siteId);
      if (!store) throw new NotFound('site', i.siteId);
      if (store.clientId !== i.clientId)
        throw new ValidationFailed([{ path: 'siteId', message: "a store of the case's client" }]);
    }
    if (!(await isActiveStaff(ctx.tx, i.ownerId)))
      throw new RuleViolation('case-rules Objects', 'the accountable owner must be an active staff member');
    if (i.windowFrom && i.windowTo && i.windowFrom > i.windowTo)
      throw new ValidationFailed([{ path: 'windowTo', message: 'after the start of the time window' }]);
    const sns = [...new Set(i.devices.map((d) => d.toUpperCase()))];
    const row = {
      id: ctx.newId(),
      clientId: i.clientId,
      siteId: i.siteId ?? null,
      type: i.type,
      priority: i.priority,
      ownerId: i.ownerId,
      status: 'new' as const,
      title: i.title,
      clientTitle: i.clientTitle ?? null,
      description: i.description ?? null,
      firmwareVersion: i.firmwareVersion ?? null,
      algorithmVersion: i.algorithmVersion ?? null,
      windowFrom: i.windowFrom ? new Date(i.windowFrom) : null,
      windowTo: i.windowTo ? new Date(i.windowTo) : null,
      evidence: i.evidence ?? null,
      visibility: 'internal' as const,
      sourceKind: i.source.kind,
      sourceRef: i.source.ref ?? null,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    };
    const devices = sns.map((sn) => ({
      id: ctx.newId(),
      clientId: i.clientId,
      caseId: row.id,
      sn,
      createdAt: ctx.now,
    }));
    const number = caseNumber(await insertCase(ctx.tx, row, devices));
    ctx.emit('cases.case.opened', { caseId: row.id, number, priority: i.priority }, i.clientId);
    return {
      result: { id: row.id, number },
      audit: {
        objectType: 'case',
        objectId: row.id,
        clientId: i.clientId,
        before: null,
        after: { ...row, number, devices: sns },
      },
    };
  },
});

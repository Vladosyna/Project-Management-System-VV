// cases.caseFacts.save — case-rules "Triage" (E6 AC6): an incomplete case goes back to the reporter, who completes the
// facts here: store, devices (added, never removed), versions, time window, evidence. Only what is given changes.
import { z } from 'zod';
import { defineCommand, NotFound, RuleViolation, ValidationFailed } from '../../kernel/index.ts';
import { casesPermissions } from '../permissions.ts';
import { activeSite, devicesOf, insertCaseDevices, lockCase, updateCase } from '../repository.ts';

const text = (max: number) => z.string().trim().min(1).max(max).optional();

export const saveCaseFacts = defineCommand({
  name: 'cases.caseFacts.save',
  permission: casesPermissions.saveCaseFacts,
  input: z.object({
    caseId: z.uuid(),
    siteId: z.uuid().optional(),
    devices: z.array(z.string().trim().min(1).max(100)).max(200).default([]),
    firmwareVersion: text(100),
    algorithmVersion: text(100),
    windowFrom: z.iso.datetime({ offset: true }).optional(),
    windowTo: z.iso.datetime({ offset: true }).optional(),
    evidence: text(5_000),
  }),
  describe: (i) => `Complete the facts of case ${i.caseId}`,
  handle: async (ctx, i) => {
    const c = await lockCase(ctx.tx, i.caseId);
    if (!c) throw new NotFound('case', i.caseId);
    if (c.status === 'closed') throw new RuleViolation('case-rules States', 'the case is closed');
    if (i.siteId) {
      const store = await activeSite(ctx.tx, i.siteId);
      if (!store) throw new NotFound('site', i.siteId);
      if (store.clientId !== c.clientId)
        throw new ValidationFailed([{ path: 'siteId', message: "a store of the case's client" }]);
    }
    const facts = {
      siteId: i.siteId ?? c.siteId,
      firmwareVersion: i.firmwareVersion ?? c.firmwareVersion,
      algorithmVersion: i.algorithmVersion ?? c.algorithmVersion,
      windowFrom: i.windowFrom ? new Date(i.windowFrom) : c.windowFrom,
      windowTo: i.windowTo ? new Date(i.windowTo) : c.windowTo,
      evidence: i.evidence ?? c.evidence,
    };
    if (facts.windowFrom && facts.windowTo && facts.windowFrom > facts.windowTo)
      throw new ValidationFailed([{ path: 'windowTo', message: 'after the start of the time window' }]);
    const known = new Set((await devicesOf(ctx.tx, c.id)).map((d) => d.sn));
    const added = [...new Set(i.devices.map((d) => d.toUpperCase()))].filter((sn) => !known.has(sn));
    await updateCase(ctx.tx, c.id, facts);
    await insertCaseDevices(
      ctx.tx,
      added.map((sn) => ({ id: ctx.newId(), clientId: c.clientId, caseId: c.id, sn, createdAt: ctx.now })),
    );
    ctx.emit('cases.case.factsSaved', { caseId: c.id }, c.clientId);
    return {
      result: { id: c.id },
      audit: {
        objectType: 'case',
        objectId: c.id,
        clientId: c.clientId,
        before: {
          siteId: c.siteId,
          firmwareVersion: c.firmwareVersion,
          algorithmVersion: c.algorithmVersion,
          windowFrom: c.windowFrom,
          windowTo: c.windowTo,
          evidence: c.evidence,
        },
        after: { ...facts, devicesAdded: added },
      },
    };
  },
});

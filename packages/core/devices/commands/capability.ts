// devices.capability.record / archive — the capability matrix (D-34 C9): the answer in force to "can we?" for a feature on a
// device model, narrowed to a firmware, an algorithm version or a country. R21: an answer that says something else than the
// one in force is refused unless it says why it changes; the earlier one stays as history.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound, ValidationFailed } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import {
  archiveCapability,
  CAPABILITY_STATUSES,
  insertCapability,
  isActiveStaff,
  lockCapability,
  lockCapabilityOf,
} from '../repository.ts';

const short = z.string().trim().min(1).max(100);

export const recordCapability = defineCommand({
  name: 'devices.capability.record',
  permission: devicesPermissions.recordCapability,
  input: z.object({
    feature: z.string().trim().min(2).max(200),
    model: short,
    /** Only when the answer depends on them. */
    firmware: short.optional(),
    algorithmVersion: short.optional(),
    /** Market law, e.g. a feature a country does not allow. */
    countryCode: z
      .string()
      .regex(/^[A-Z]{2}$/, 'ISO 3166-1 alpha-2')
      .optional(),
    status: z.enum(CAPABILITY_STATUSES),
    note: z.string().trim().min(1).max(1000).optional(),
    /** The test, release note or message the answer comes from. */
    evidence: z.string().trim().min(3).max(500),
    ownerId: z.uuid(),
    answeredOn: z.iso.date(),
    changeReason: z.string().trim().min(3).max(500).optional(),
  }),
  describe: (i) => `Record capability: ${i.feature} on ${i.model} — ${i.status}`,
  handle: async (ctx, i) => {
    if (i.answeredOn > ctx.now.toISOString().slice(0, 10))
      throw new ValidationFailed([{ path: 'answeredOn', message: 'not in the future' }]);
    if (!(await isActiveStaff(ctx.tx, i.ownerId))) throw new NotFound('user', i.ownerId);
    const known = await lockCapabilityOf(ctx.tx, i);
    if (known && known.status !== i.status && !i.changeReason)
      throw new Conflict(
        `R21: the answer in force is "${known.status}" (${known.answeredOn}, ${known.evidence}); say why it changes`,
      );
    if (known) await archiveCapability(ctx.tx, known.id, ctx.now);
    const row = { id: ctx.newId(), ...i, recordedBy: ctx.actor.id, createdAt: ctx.now };
    if (!(await insertCapability(ctx.tx, row)))
      throw new Conflict('somebody answered the same question just now');
    ctx.emit('devices.capability.recorded', { capabilityId: row.id, status: row.status }, null);
    return {
      result: { id: row.id, replaced: known?.id ?? null },
      audit: {
        objectType: 'capability',
        objectId: row.id,
        clientId: null,
        before: known ?? null,
        after: row,
      },
    };
  },
});

export const withdrawCapability = defineCommand({
  name: 'devices.capability.archive',
  permission: devicesPermissions.withdrawCapability,
  input: z.object({ capabilityId: z.uuid(), reason: z.string().trim().min(3).max(500) }),
  describe: (i) => `Withdraw capability answer ${i.capabilityId}: ${i.reason}`,
  handle: async (ctx, i) => {
    const row = await lockCapability(ctx.tx, i.capabilityId);
    if (!row) throw new NotFound('capability', i.capabilityId);
    await archiveCapability(ctx.tx, row.id, ctx.now);
    return {
      result: { id: row.id },
      audit: {
        objectType: 'capability',
        objectId: row.id,
        clientId: null,
        before: row,
        after: { archivedAt: ctx.now, reason: i.reason },
      },
    };
  },
});

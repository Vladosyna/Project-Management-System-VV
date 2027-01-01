// PC AC2 (D-50): the installer names the people it sends to a job, a director or PM confirms them or refuses with a reason. The
// audit keeps how many people, never their names or phones. Nobody outside Vionvision and the own company sees them here.
import { z } from 'zod';
import {
  Conflict,
  defineCommand,
  Forbidden,
  NotFound,
  RuleViolation,
  type CommandContext,
} from '../../kernel/index.ts';
import { installersPermissions } from '../permissions.ts';
import {
  insertCrew,
  isComing,
  latestCrewOfJob,
  lockActiveJob,
  ownJobClient,
  settleCrew,
} from '../repository.ts';

const name = z.string().trim().min(1).max(100);
export const CrewMember = z.object({
  firstName: name,
  lastName: name,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[\d ()-]{6,25}$/),
  vehicle: z.string().trim().min(1).max(20).nullable().default(null),
  /** D-101: the number only, where a store asks for it at the door; never a scan. */
  passport: z
    .string()
    .trim()
    .regex(/^[\p{L}\d][\p{L}\d -]{3,29}$/u)
    .nullable()
    .default(null),
});

const byAPerson = (ctx: CommandContext) => {
  if (ctx.actor.via !== undefined) throw new Forbidden('a person names and confirms a crew');
};

export const nameCrew = defineCommand({
  name: 'installers.crew.name',
  permission: installersPermissions.nameCrew,
  input: z.object({ jobId: z.uuid(), members: z.array(CrewMember).min(1).max(20) }),
  describe: (i) => `Name a crew of ${String(i.members.length)} for job ${i.jobId}`,
  handle: async (ctx, { jobId, members }) => {
    byAPerson(ctx);
    const clientId = await ownJobClient(ctx.tx, jobId);
    if (!clientId) throw new NotFound('installer_job', jobId);
    const id = ctx.newId();
    const row = { id, jobId, clientId, members, createdBy: ctx.actor.id, createdAt: ctx.now };
    await insertCrew(ctx.tx, row);
    return {
      result: { id },
      audit: {
        ...{ objectType: 'installer_crew', objectId: id, clientId, before: null },
        after: { jobId, people: members.length },
      },
    };
  },
});

/** D-101: the PM writes the crew down as the installer gave it (by phone or mail); entered by a person, it is confirmed. */
export const recordCrew = defineCommand({
  name: 'installers.crew.record',
  permission: installersPermissions.recordCrew,
  input: z.object({ jobId: z.uuid(), members: z.array(CrewMember).min(1).max(20) }),
  describe: (i) => `Record a crew of ${String(i.members.length)} for job ${i.jobId}`,
  handle: async (ctx, { jobId, members }) => {
    byAPerson(ctx);
    const job = await lockActiveJob(ctx.tx, jobId);
    if (!job) throw new NotFound('installer_job', jobId);
    if (!isComing(job.status))
      throw new RuleViolation('D-50, D-101', 'people are named for an approved or scheduled job');
    const { clientId } = job;
    const id = ctx.newId();
    const by = { createdBy: ctx.actor.id, createdAt: ctx.now };
    const settled = { outcome: 'confirmed' as const, settledBy: ctx.actor.id, settledAt: ctx.now };
    await insertCrew(ctx.tx, { id, jobId, clientId, members, ...by, ...settled });
    return {
      result: { id },
      audit: {
        ...{ objectType: 'installer_crew', objectId: id, clientId, before: null },
        after: { jobId, people: members.length, outcome: 'confirmed' },
      },
    };
  },
});

export const settleCrewList = defineCommand({
  name: 'installers.crew.settle',
  permission: installersPermissions.settleCrew,
  input: z
    .object({
      jobId: z.uuid(),
      crewId: z.uuid(),
      outcome: z.enum(['confirmed', 'refused']),
      reason: z.string().trim().min(1).max(500).optional(),
    })
    .refine((i) => i.outcome === 'confirmed' || i.reason, 'say why it is refused'),
  describe: (i) => `Set crew ${i.crewId} to ${i.outcome}`,
  handle: async (ctx, { jobId, crewId, outcome, reason }) => {
    byAPerson(ctx);
    const job = await lockActiveJob(ctx.tx, jobId);
    if (!job) throw new NotFound('installer_job', jobId);
    const crew = await latestCrewOfJob(ctx.tx, jobId);
    if (crew?.id !== crewId || crew.outcome !== null)
      throw new Conflict('The crew was settled or replaced by a newer list');
    const settled = { outcome, settledBy: ctx.actor.id, settledAt: ctx.now, settledReason: reason ?? null };
    await settleCrew(ctx.tx, crewId, settled);
    return {
      result: { id: crewId },
      audit: {
        ...{
          objectType: 'installer_crew',
          objectId: crewId,
          clientId: job.clientId,
          before: { outcome: null },
        },
        after: { jobId, outcome, reason: reason ?? null },
      },
    };
  },
});

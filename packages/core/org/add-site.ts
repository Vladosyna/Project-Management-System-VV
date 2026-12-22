// org — adds one project/site with its Project ID (SOP-DEL-02 §3, D-18), inside a command that has checked its own
// permission and writes the audit: creating a store, or accepting one the market proposed (MI-5).
import { NotFound, type CommandContext } from '../kernel/index.ts';
import { findActiveProgrammeOf, insertSite, lockActiveClient, maxRunningNo } from './repository.ts';
import { projectIdOf } from './rules/project-id.ts';

export interface NewSite {
  readonly clientId: string;
  readonly programmeId?: string | undefined;
  readonly countryCode: string;
  readonly cityCode: string;
  readonly cityName: string;
  readonly name: string;
  readonly standard: 'L' | 'S';
}

export async function addSite(ctx: CommandContext, i: NewSite) {
  const owner = await lockActiveClient(ctx.tx, i.clientId);
  if (!owner) throw new NotFound('client', i.clientId);
  if (i.programmeId && !(await findActiveProgrammeOf(ctx.tx, owner.id, i.programmeId))) {
    throw new NotFound('programme', i.programmeId);
  }
  const runningNo = (await maxRunningNo(ctx.tx, owner.id, i.cityCode)) + 1;
  const projectId = projectIdOf({
    shortCode: owner.shortCode,
    countryCode: i.countryCode,
    cityCode: i.cityCode,
    runningNo,
  });
  const row = {
    id: ctx.newId(),
    clientId: owner.id,
    projectId,
    countryCode: i.countryCode,
    cityCode: i.cityCode,
    cityName: i.cityName,
    runningNo,
    name: i.name,
    standard: i.standard,
    programmeId: i.programmeId ?? null,
  };
  await insertSite(ctx.tx, { ...row, createdAt: ctx.now });
  ctx.emit('org.site.created', { siteId: row.id, projectId }, owner.id);
  return row;
}

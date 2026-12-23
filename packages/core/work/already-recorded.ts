// D-69 (4) (Vlad, 22 Dec): an AI proposal that says what OCS already records is not worth a person's time. Only an exact
// match on every value the proposal gives counts; anything new or different stays a proposal. A case, a case comment, a
// firmware issue or an installer job may rightly be the same twice, so those always go to a person.
import type { z } from 'zod';
import type { CommandContext } from '../kernel/index.ts';
import { recordCovers } from '../commercial/index.ts';
import { recordedDevice } from '../devices/index.ts';
import { recordedPlan } from '../quotations/index.ts';
import { proposalTargets, type ProposalTarget } from './proposal-targets.ts';
import { sameAction } from './repository.ts';

export interface RecordedAs {
  readonly type: 'device' | 'site_proposal' | 'action' | 'commercial_record';
  readonly id: string;
}
type InputOf<K extends ProposalTarget> = z.output<(typeof proposalTargets)[K]['input']>;

/** `raw` is what the agent wrote, `parsed` the same after the target's schema: a default is not a claim. */
export async function alreadyRecorded(
  tx: CommandContext['tx'],
  siteId: string | undefined,
  target: ProposalTarget,
  raw: Readonly<Record<string, unknown>>,
  parsed: unknown,
): Promise<RecordedAs | undefined> {
  if (siteId === undefined) return undefined;
  if (target === 'commercial.record.linkSites') {
    const link = parsed as InputOf<typeof target>;
    return (await recordCovers(tx, link, siteId))
      ? { type: 'commercial_record', id: link.recordId }
      : undefined;
  }
  if ((parsed as { siteId?: string }).siteId !== siteId) return undefined;
  if (target === 'devices.device.register') {
    const { status, ...claims } = parsed as InputOf<typeof target>;
    const id = await recordedDevice(tx, { ...claims, ...(raw.status === undefined ? {} : { status }) });
    return id === undefined ? undefined : { type: 'device', id };
  }
  if (target === 'quotations.proposal.save') {
    const id = await recordedPlan(tx, parsed as InputOf<typeof target>);
    return id === undefined ? undefined : { type: 'site_proposal', id };
  }
  if (target === 'work.action.create') {
    const { visibility, ...claims } = parsed as InputOf<typeof target>;
    const id = await sameAction(tx, { ...claims, ...(raw.visibility === undefined ? {} : { visibility }) });
    return id === undefined ? undefined : { type: 'action', id };
  }
  return undefined;
}

// Access register job — domain/rules.md R45 (I6, D-58), P1: a role in a client's system that ends within 7 days, has ended,
// or belongs to somebody who left. One internal action per role: for its holder, or for who recorded it once the holder
// left. Withdrawn when the role is extended or given back.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { systemAccessList } from '@ocs/core/org';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

export const accessRef = (id: string) => `R45:${id}`;
const TITLE = 300;
const DUE = ['holder_left', 'expiring', 'expired'];

export async function runAccessAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('access-alerts');
  const roles = await kernel.read(systemAccessList, actor, {});
  const alerts = roles
    .filter((r) => DUE.includes(r.state))
    .map((r) => {
      const left = r.state === 'holder_left';
      const what = `"${r.role}" in ${r.system}`;
      const title = left
        ? `${r.clientCode}: ${r.holder ?? 'the holder'} left and still has ${what} — have it taken back (R45)`
        : `${r.clientCode}: ${what} ends on ${r.expiresOn ?? ''} — extend it or give it back (R45)`;
      return {
        clientId: r.clientId,
        ref: accessRef(r.id),
        level: 'P1' as const,
        ownerId: left ? r.recordedBy : r.holderId,
        title: title.slice(0, TITLE),
      };
    });
  const refs = roles.filter((r) => !DUE.includes(r.state)).map((r) => accessRef(r.id));
  const raised =
    alerts.length > 0 ? (await kernel.execute(raiseAlert, actor, { alerts }, 'system')).created.length : 0;
  const reason = 'The role was extended or given back';
  const withdrawn =
    refs.length > 0
      ? (await kernel.execute(resolveAlert, actor, { refs, reason }, 'system')).withdrawn.length
      : 0;
  return { raised, withdrawn };
}

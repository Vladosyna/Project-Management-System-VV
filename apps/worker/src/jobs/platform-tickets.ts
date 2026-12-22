// Platform ticket job (E6 AC7, D-65): one complete read of the ticket centre → one core command as the system actor.
// A failed read changes no ticket; the failure is recorded so the screen says how old the tickets are. Read only:
// nothing is written to the ticket centre here. Logs carry counts, never ticket content.
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { autoLink, recordSyncFailure, syncTickets } from '@ocs/core/tickets';
import { TicketCenterError, type PlatformTickets } from '../adapters/platform-tickets/index.ts';

export type PlatformTicketsRun =
  | {
      readonly read: number;
      readonly added: number;
      readonly changed: number;
      readonly linked: number | 'failed';
    }
  | { readonly failed: string };

export async function runPlatformTicketsJob(
  kernel: Pick<Kernel, 'execute'>,
  center: PlatformTickets,
): Promise<PlatformTicketsRun> {
  const actor = systemActor('platform-tickets');
  try {
    const tickets = await center.allTickets();
    const r = await kernel.execute(syncTickets, actor, { center: 'eu', tickets }, 'system');
    // D-65 (2): what people linked before is followed without asking again. The read was good, so a failure here is not
    // a failed read; the next run tries again.
    const linked = await kernel.execute(autoLink, actor, { center: 'eu' }, 'system').then(
      (x) => x.linked,
      () => 'failed' as const,
    );
    return { read: tickets.length, added: r.added.length, changed: r.changed.length, linked };
  } catch (err) {
    const failed = err instanceof TicketCenterError ? err.message : 'the tickets could not be saved';
    await kernel.execute(recordSyncFailure, actor, { center: 'eu', error: failed }, 'system');
    return { failed };
  }
}

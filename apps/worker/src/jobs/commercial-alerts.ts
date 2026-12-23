// Commercial alerts job — domain/rules.md R14 (installed without PO), R24 (installed without DPIA), R26 (site without
// owner), D-34 N2; R5 (accepted, no client invoice after 5 working days); R27 (approved installer cost above the
// client price, P-03); R13 (overlapping open client POs); R40 (confirmed PO, no country LPA, D-45); R25 (a confirmed
// installer invoice on a site without a client PO, E12 AC7). Hourly: raises an internal action per gap (owner: the
// project's PM; R26: each Delivery Director) and withdraws the action once the gap is closed. Idempotent through the
// alert ref.
import { gaps } from '@ocs/core/commercial';
import { systemActor, type Kernel } from '@ocs/core/kernel';
import { poOverrun, poOverrunRule, storeAmounts } from '@ocs/core/quotations';
import { raiseAlert, resolveAlert } from '@ocs/core/work';

export const gapRef = (
  rule: 'R5' | 'R13' | 'R14' | 'R24' | 'R25' | 'R26' | 'R27' | 'R40' | 'R41' | 'R46',
  siteId: string,
  ownerId?: string,
) => (ownerId ? `${rule}:${siteId}:${ownerId}` : `${rule}:${siteId}`);

const TITLE = {
  R5: 'accepted 5 working days ago without a client invoice — record the invoice (R5)',
  R13: 'in more than one open client PO — keep one, archive the others (R13)',
  R14: 'installed without a client PO — record the PO (R14)',
  R46: 'the client PO promised by the letter of commitment is late — get it (R46)',
  R24: 'installed without an approved DPIA — calibration stays blocked (R24)',
  R25: 'installer invoice recorded without a client PO — get the PO before paying (R25)',
  R26: 'project without an owner — assign a PM (R26)',
  R27: 'approved installer cost is above the client price — review the margin (R27)',
  R40: "client PO recorded, but no approved LPA for the store's country — record the LPA (R40)",
} as const;

/** domain/rules.md levels; the due date follows from the level (D-38). */
const LEVEL = {
  R5: 'P1',
  R13: 'P0',
  R14: 'P0',
  R24: 'P0',
  R25: 'P0',
  R27: 'P0',
  R40: 'P1',
  R46: 'P0',
} as const;
const FLAG = {
  R5: 'r5',
  R13: 'r13',
  R14: 'r14',
  R24: 'r24',
  R25: 'r25',
  R27: 'r27',
  R40: 'r40',
  R46: 'r46',
} as const;

export async function runCommercialAlertsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = systemActor('commercial-alerts');
  const { sites, directors, pos } = await kernel.read(gaps, actor, {});
  const raise: { siteId: string; ref: string; title: string; level: 'P0' | 'P1'; ownerId?: string }[] = [];
  const clear: string[] = [];
  for (const s of sites) {
    for (const rule of ['R14', 'R24', 'R25', 'R5', 'R27', 'R13', 'R40', 'R46'] as const) {
      const ref = gapRef(rule, s.siteId);
      if (s[FLAG[rule]])
        raise.push({ siteId: s.siteId, ref, title: `${s.projectId}: ${TITLE[rule]}`, level: LEVEL[rule] });
      else clear.push(ref);
    }
    for (const d of directors) {
      const ref = gapRef('R26', s.siteId, d);
      if (s.r26)
        raise.push({ siteId: s.siteId, ref, title: `${s.projectId}: ${TITLE.R26}`, level: 'P1', ownerId: d });
      else clear.push(ref);
    }
  }
  // R41: one alert per PO (ref by the PO record), on the store it was entered on.
  for (const po of pos) {
    const ref = gapRef('R41', po.siteId, po.recordId);
    const stores = await kernel.read(storeAmounts, actor, { siteIds: po.siteIds, part: po.part });
    const r = poOverrun({ poAmount: po.amount, currency: po.currency, stores });
    if (r.over) {
      const by = [r.calculated && `calculated ${r.calculated}`, r.quoted && `quoted ${r.quoted}`]
        .filter(Boolean)
        .join(', ');
      raise.push({
        siteId: po.siteId,
        ref,
        level: poOverrunRule.level,
        title: `${po.projectId}: client PO ${po.amount} ${po.currency} exceeded (${by}) — check the PO or the pricing (R41)`,
      });
    } else clear.push(ref);
  }
  const raised =
    raise.length > 0 ? await kernel.execute(raiseAlert, actor, { alerts: raise }, 'system') : null;
  const cleared =
    clear.length > 0
      ? await kernel.execute(resolveAlert, actor, { refs: clear, reason: 'Commercial gap closed' }, 'system')
      : null;
  return { raised: raised?.created.length ?? 0, withdrawn: cleared?.withdrawn.length ?? 0 };
}

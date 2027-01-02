// Device check as proposals (Vlad, 2 Jan 2027): a camera that the platform lists at a store, or that arrived there, and that
// nobody entered in OCS is proposed for the store's device list, one proposal per store. A person accepts; another AI agent can
// check it against the same report. Worked out from the records, without a model, entered as the central agent (D-88).
import { aiAgentActor, DomainError, type Kernel } from '@ocs/core/kernel';
import { deviceCheck } from '@ocs/core/shipments';
import { createAiProposal, openAiProposals } from '@ocs/core/work';

type Finding = Awaited<ReturnType<typeof deviceCheck.handle>>['stores'][number]['findings'][number];

export const checkRef = (siteId: string) => `device-check:${siteId}`;
/** The serial numbers a proposal would enter, whoever made it. */
function serials(p: { targetCommand: string; input: unknown }): string[] {
  const input = p.input as { sn?: unknown; rows?: unknown };
  const rows = Array.isArray(input.rows) ? (input.rows as { sn?: unknown }[]) : [input];
  if (!['devices.device.import', 'devices.device.register'].includes(p.targetCommand)) return [];
  return rows.flatMap(({ sn }) => (typeof sn === 'string' ? [sn.toUpperCase()] : []));
}
const sourceOf = (rows: readonly Finding[]) => {
  const listed = rows.filter((f) => f.kind === 'not_registered').length;
  const waybills = [...new Set(rows.flatMap((f) => (f.awb ? [f.awb] : [])))];
  return [
    ...(listed > 0 ? [`${String(listed)} on the device platform`] : []),
    ...(waybills.length > 0 ? [`${String(rows.length - listed)} arrived with ${waybills.join(', ')}`] : []),
  ].join('; ');
};

export async function runDeviceProposalsJob(kernel: Pick<Kernel, 'execute' | 'read'>) {
  const actor = aiAgentActor();
  const { stores } = await kernel.read(deviceCheck, actor, {});
  const open = await kernel.read(openAiProposals, actor, {});
  // What a person turned down is not asked again for a week; then it is, while the records still differ.
  const refused = (await kernel.read(openAiProposals, actor, { state: 'decided' })).filter(
    (p) => p.status === 'rejected',
  );
  const asked = new Set([...open, ...refused].flatMap(serials));
  const run = { proposed: 0, devices: 0, refused: 0 };
  for (const store of stores) {
    const seen = new Set<string>();
    const missing = store.findings.filter((f) => {
      // On the platform OCS has the device and its model already; one that only arrived is new and needs its model.
      const fits = f.kind === 'not_registered' || (f.kind === 'arrived_not_listed' && f.model !== null);
      const sn = f.code.toUpperCase();
      if (!fits || asked.has(sn) || seen.has(sn)) return false;
      seen.add(sn);
      return true;
    });
    if (missing.length === 0) continue;
    const rows = missing
      .slice(0, 1000)
      .map((f) => ({
        sn: f.code,
        ...(f.kind === 'arrived_not_listed' && f.model ? { model: f.model } : {}),
      }));
    const source = `Device check: ${sourceOf(missing)}`.slice(0, 300);
    try {
      await kernel.execute(
        createAiProposal,
        actor,
        {
          siteId: store.siteId,
          targetCommand: 'devices.device.import',
          input: { siteId: store.siteId, rows, source },
          source: { kind: 'kb_file', ref: checkRef(store.siteId), label: source.slice(0, 200) },
        },
        'system',
      );
      run.proposed += 1;
      run.devices += rows.length;
    } catch (e) {
      if (!(e instanceof DomainError)) throw e;
      run.refused += 1;
    }
  }
  return run;
}

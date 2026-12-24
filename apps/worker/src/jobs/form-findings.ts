// D-88 (Vlad, 24 Dec): the central agent reads each Market Input form when the market submits it, one by one, driven by the
// outbox. The answers themselves are in OCS already; it looks for what they mean for somebody: a task, a note, a date. A form
// sent again is read for its changes only. The people named in a form are personal data and are not sent to the model.
import { caseList } from '@ocs/core/cases';
import { requestForm } from '@ocs/core/forms';
import { aiAgentActor, type Kernel } from '@ocs/core/kernel';
import { siteList } from '@ocs/core/org';
import type { OutboxHandler } from '@ocs/core/runtime';
import { openActions } from '@ocs/core/work';
import { letterReading, type LetterReader } from '../adapters/letter-reader/index.ts';
import { openWorkFor, putFindings } from './agent-findings.ts';

/** Forms submitted before the agent was switched on are not read: people dealt with them. */
const WEEK_MS = 7 * 86_400_000;
const isPersonal = (f: { key: string; type: string }) => f.type === 'email' || f.key.includes('contact');
const text = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));

export function formFindingHandlers(
  kernel: Pick<Kernel, 'execute' | 'read'>,
  reader: LetterReader,
  clock: () => Date = () => new Date(),
): Record<string, OutboxHandler> {
  const actor = aiAgentActor();
  return {
    'forms.request.submitted': async (e) => {
      const requestId = (e.payload as { requestId?: unknown } | null)?.requestId;
      if (typeof requestId !== 'string') return;
      const form = await kernel.read(requestForm, actor, { requestId });
      const site = (await kernel.read(siteList, actor, {})).find((s) => s.id === form.siteId);
      const last = form.revisions[0];
      if (!site || !last) return;
      if (clock().getTime() - new Date(last.at).getTime() > WEEK_MS) return;
      // A submission has no changed fields of its own; the revisions between two of them are single changes.
      const before = form.revisions.slice(1).find((r) => r.changes.length === 0)?.at ?? '';
      const lines = form.fields
        .filter((f) => f.applies && !isPersonal(f))
        .flatMap((f) => [
          ...(f.answer && f.answer.at > before ? [`${f.labelEn}: ${text(f.answer.value)}`] : []),
          ...f.comments
            .filter((c) => c.side === 'market' && c.at > before)
            .map((c) => `${f.labelEn}, comment: ${c.body}`),
        ]);
      if (lines.length === 0) return;
      const work = {
        cases: (await kernel.read(caseList, actor, {})).filter((c) => c.siteId === site.id),
        tasks: await kernel.read(openActions, actor, { siteId: site.id }),
      };
      const { projectId, name, cityName: city } = site;
      const label = `${form.template.name}, ${projectId}`;
      const said = await reader.read({
        letter: { subject: label, body: lines.join('\n'), sentAt: last.at },
        stores: [{ projectId, name, city }],
        ...openWorkFor(work, [site]),
        // The form itself was just answered; what it leaves empty the market knows.
        emptyFields: [],
      });
      // Any other shape is an error: the outbox tries again later, and the same proposal is not made twice.
      const { findings } = letterReading.parse(said);
      const from = {
        kind: 'form' as const,
        ref: `form_request:${form.id}`,
        label,
        saidAt: new Date(last.at),
      };
      await putFindings(kernel, { findings, sites: [site], work, from, now: clock() });
    },
  };
}

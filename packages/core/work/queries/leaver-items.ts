// work.leaverItems.read — R33 (domain/rules.md, D-34 C8), for the hourly alert run: open actions, cases and work items
// still owned by a person flagged as leaving, counted per store, for each director (they move them with
// work.owner.transfer). Stores without a PM or with a leaving PM are R26. `over`: open R33 alerts that no longer apply.
// A case without a store cannot carry an action and is only counted. The system actor only.
import { z } from 'zod';
import { openCaseWorkOf } from '../../cases/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { leaverWork } from '../repository.ts';

interface Counts {
  readonly siteId: string;
  readonly leaverId: string;
  readonly leaver: string;
  actions: number;
  cases: number;
  workItems: number;
}

export const leaverItems = defineQuery({
  name: 'work.leaverItems.read',
  permission: workPermissions.leaverItems,
  input: z.object({}),
  handle: async (ctx) => {
    const { leavers, actions, raised, directors } = await leaverWork(ctx.tx);
    const caseWork = await openCaseWorkOf(
      ctx.tx,
      leavers.map((l) => l.id),
    );
    const perStore = new Map<string, Counts>();
    let withoutStore = 0;
    const add = (ownerId: string | null, siteId: string | null, kind: 'actions' | 'cases' | 'workItems') => {
      const leaver = leavers.find((l) => l.id === ownerId);
      if (!leaver) return;
      if (siteId === null) {
        withoutStore += 1;
        return;
      }
      const key = `${leaver.id}:${siteId}`;
      const row = perStore.get(key) ?? {
        siteId,
        leaverId: leaver.id,
        leaver: leaver.name,
        actions: 0,
        cases: 0,
        workItems: 0,
      };
      row[kind] += 1;
      perStore.set(key, row);
    };
    for (const a of actions) add(a.ownerId, a.siteId, 'actions');
    for (const c of caseWork) add(c.ownerId, c.siteId, c.kind === 'case' ? 'cases' : 'workItems');
    const due = [...perStore.values()].flatMap((row) =>
      directors
        .filter((d) => d !== row.leaverId)
        .map((ownerId) => ({ ...row, ownerId, ref: `R33:${row.leaverId}:${row.siteId}:${ownerId}` })),
    );
    const wanted = new Set(due.map((d) => d.ref));
    return { due, over: raised.filter((ref) => !wanted.has(ref)), withoutStore };
  },
});

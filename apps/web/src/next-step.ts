// D-69 (2): the next step of a store is the open action a person chose; while none is chosen, the earliest task people
// set. An automatic alert is a sign that something is wrong, not a step.
import type { OpenAction } from './api.ts';

export function nextStepOf(actions: readonly OpenAction[]): OpenAction | undefined {
  return (
    actions.find((a) => a.nextStep) ??
    actions
      .filter((a) => a.source.kind !== 'alert')
      .reduce<OpenAction | undefined>((first, a) => (first && first.due <= a.due ? first : a), undefined)
  );
}

/** The next step of every store that has one, by Project ID. */
export function nextSteps(actions: readonly OpenAction[]): ReadonlyMap<string, OpenAction> {
  const byProject = new Map<string, OpenAction[]>();
  for (const a of actions)
    if (a.projectId) byProject.set(a.projectId, [...(byProject.get(a.projectId) ?? []), a]);
  return new Map(
    [...byProject].flatMap(([id, list]) => {
      const next = nextStepOf(list);
      return next ? [[id, next] as const] : [];
    }),
  );
}

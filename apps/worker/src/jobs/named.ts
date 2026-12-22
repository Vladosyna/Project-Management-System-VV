/** The first three names and how many more, short enough for an action's title. */
export const named = (labels: readonly string[]) =>
  labels.slice(0, 3).join(', ').slice(0, 120) +
  (labels.length > 3 ? ` and ${String(labels.length - 3)} more` : '');

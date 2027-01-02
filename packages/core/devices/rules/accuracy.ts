// I8 (D-58; CIP-L "Accuracy Test Report"): accuracy of a count against a manual count, in percent. Pure; the client's own
// threshold decides pass or fail, and without one there is no verdict.
export interface Counted {
  readonly systemCount: number;
  readonly manualCount: number;
  /** D-108: gender or age: the same count per class. */
  readonly classes?: readonly { readonly system: number; readonly manual: number }[] | null;
}

/** 100 % minus the difference relative to the manual count, never below 0, one decimal, rounded down (99.96 is not 100). */
export function accuracyPercent(c: Counted): number {
  if (c.classes && c.classes.length > 0) {
    // Everyone put in the right class, of everyone the person counted.
    const right = c.classes.reduce((n, x) => n + Math.min(x.system, x.manual), 0);
    const all = c.classes.reduce((n, x) => n + x.manual, 0);
    return all === 0 ? 0 : Math.floor((right / all) * 1000 + 1e-6) / 10;
  }
  const missed = (Math.abs(c.systemCount - c.manualCount) / c.manualCount) * 100;
  // The small term takes back what floating point loses, e.g. 95.00000000000001 → 95.
  return Math.floor(Math.max(100 - missed, 0) * 10 + 1e-6) / 10;
}

export function verdict(percent: number, minPercent: number | null): 'passed' | 'failed' | null {
  if (minPercent === null) return null;
  return percent >= minPercent ? 'passed' : 'failed';
}

// R31 (domain/rules.md §31, D-34 C3) — evaluator. Reads only ./readiness-evidence.config.ts. Decides; never throws.
import { checklistState } from '../../forms/index.ts';
import { readinessEvidenceRule as rule } from './readiness-evidence.config.ts';

export interface ReadinessItem {
  readonly key: string;
  /** The current answer's value; undefined when the item is not answered. */
  readonly value?: unknown;
  readonly hasFile: boolean;
}

export interface ReadinessEvidenceInput {
  /** Working days from today to the planned installation date; null without one. */
  readonly workingDaysToInstallation: number | null;
  readonly reached: readonly string[];
  readonly items: readonly ReadinessItem[];
}

function hasWrittenEvidence(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const text = (value as Record<string, unknown>)[rule.writtenEvidenceKey];
  return typeof text === 'string' && text.trim() !== '';
}

/** The keys of the D−2 items without evidence, once the installation is D−2 or closer; [] otherwise. */
export function readinessItemsWithoutEvidence(input: ReadinessEvidenceInput): string[] {
  if (input.workingDaysToInstallation === null) return [];
  if (input.reached.includes(rule.alertEndsAt)) return [];
  if (input.workingDaysToInstallation > rule.days) return [];
  // D-70: an item that does not apply, or comes later without blocking (agreed by the PM), needs no evidence.
  const settled = (i: ReadinessItem) =>
    ['not_applicable', 'later'].includes(checklistState(i.value, i.hasFile));
  return input.items
    .filter((i) => !i.hasFile && !hasWrittenEvidence(i.value) && !settled(i))
    .map((i) => i.key);
}

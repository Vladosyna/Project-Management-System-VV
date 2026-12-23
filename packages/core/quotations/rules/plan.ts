// D-60: a store's installation plan — catalogue lines (code × count). Versions saved before D-60 hold free-text lines
// (model × count, D-43) and are read as they are. A quotation prices the sensors and edge devices only, by their model
// (D-40, D-42); accessories are planned and stocked (D-59) but not quoted.
import { z } from 'zod';
import { catalogue, catalogueItem, CATALOGUE_CODES } from './catalogue.config.ts';
import type { Devices } from './quotation.ts';

const planCount = z.number().int().min(1).max(1000);
export const cataloguePlanLine = z.object({ code: z.enum(CATALOGUE_CODES), count: planCount });
const storedPlan = z.array(
  z.union([cataloguePlanLine, z.object({ model: z.string().min(1), count: planCount })]),
);

export type PlanLine =
  { readonly code: string; readonly count: number } | { readonly model: string; readonly count: number };
const keyOf = (l: PlanLine) => ('code' in l ? l.code : l.model);

/** The devices a quotation prices: sensors and edge devices by model, summed; legacy lines unchanged. */
export function quotedDevices(lines: readonly PlanLine[]): Devices[] {
  const byModel = new Map<string, number>();
  for (const l of lines) {
    const model = 'code' in l ? catalogueItem(l.code)?.model : l.model;
    if (model) byModel.set(model, (byModel.get(model) ?? 0) + l.count);
  }
  return [...byModel].map(([model, count]) => ({ model, count }));
}

/** What changed from one version to the next, per line (0 = not in that version), in the next version's order. */
export function planChanges(before: readonly PlanLine[], after: readonly PlanLine[]) {
  const was = new Map(before.map((l) => [keyOf(l), l.count]));
  const now = new Map(after.map((l) => [keyOf(l), l.count]));
  const keys = [...new Set([...now.keys(), ...was.keys()])];
  return keys
    .map((item) => ({ item, from: was.get(item) ?? 0, to: now.get(item) ?? 0 }))
    .filter((c) => c.from !== c.to);
}

/** Numbered installation points may use the sensor models in the active proposal. */
export function proposedSensorModels(items: unknown): Map<string, number> {
  const modelCounts = new Map<string, number>();
  for (const line of storedPlan.parse(items)) {
    const sensor =
      'code' in line
        ? catalogueItem(line.code)
        : catalogue.find((item) => item.kind === 'sensor' && item.model === line.model);
    if (sensor?.kind === 'sensor' && sensor.model)
      modelCounts.set(sensor.model, (modelCounts.get(sensor.model) ?? 0) + line.count);
  }
  return modelCounts;
}

/** What a stored plan needs, per catalogue code, or per model in a plan older than D-60. */
export function plannedCounts(items: unknown): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of storedPlan.parse(items)) {
    const key = keyOf(line);
    counts.set(key, (counts.get(key) ?? 0) + line.count);
  }
  return counts;
}

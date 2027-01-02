// D-85, D-103: which sensors a source states: a catalogue code, or a model where it names no colour. A person picks the colour
// then; it is never guessed.
import { z } from 'zod';
import { catalogue } from './catalogue.config.ts';

const sensors = catalogue.filter((c) => c.kind === 'sensor');
export const SENSOR_TYPES: readonly string[] = [
  ...new Set([...sensors.map((c) => c.code), ...sensors.map((c) => c.model)]),
];
export const statedSensors = z
  .array(
    z.object({
      type: z.enum(SENSOR_TYPES as [string, ...string[]]),
      count: z.number().int().min(1).max(1000),
    }),
  )
  .min(1)
  .max(SENSOR_TYPES.length)
  .refine((list) => new Set(list.map((s) => s.type)).size === list.length, 'each type once')
  .transform((list) => [...list].sort((a, b) => a.type.localeCompare(b.type)));
export type StatedSensors = readonly { readonly type: string; readonly count: number }[];

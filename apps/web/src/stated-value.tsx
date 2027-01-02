// R49 (D-85): a person confirms a value a source states. Where OCS has none it is written at once where it is kept: the
// date as the planned installation date, the sensors as the first installation plan. Each write is the command of its own
// screen, with its rules and its line in the audit log; it goes first, so a refused one leaves the value waiting.
import { useEffect, useState } from 'react';
import { SelectField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  loadProposal,
  loadStoreFacts,
  saveProposal,
  settleStoreFact,
  writeLifecycle,
  type StatedFact,
  type StatedSensors,
} from './api.ts';

/** The model is not known yet: the number is confirmed, the plan is made later. */
export const NO_MODEL = 'none';

export type Picks = Readonly<Record<string, string>>;
/** A catalogue code of a sensor ends with its colour; a model alone ("G6") does not. */
const hasColour = (type: string) => /-[WB]$/.test(type);

/** What a person still chooses before these sensors can be a plan: a model whose colour is not stated, '' for no model at all. */
export const openTypes = (sensors: StatedSensors | null | undefined): string[] =>
  sensors ? sensors.map((s) => s.type).filter((type) => !hasColour(type)) : [''];

/** The sensors as a plan; null when a model is not known yet. */
function planOf(c: Confirmed) {
  const counts = new Map<string, number>();
  for (const { type, count } of c.sensors ?? [{ type: '', count: Number(c.value) }]) {
    const code = hasColour(type) ? type : (c.picks?.[type] ?? NO_MODEL);
    if (code === NO_MODEL) return null;
    counts.set(code, (counts.get(code) ?? 0) + count);
  }
  return [...counts].map(([code, count]) => ({ code, count }));
}

/** "3 × Sensor G6, white; 1 × G6S". */
export const sensorsText = (t: ReturnType<typeof useI18n>['t'], sensors: StatedSensors) =>
  sensors
    .map((s) => `${String(s.count)} × ${hasColour(s.type) ? t(`catalogue.${s.type}` as MessageKey) : s.type}`)
    .join('; ');

export interface Confirmed {
  readonly fact: StatedFact;
  readonly value: string;
  readonly reason: string;
  /** Which source states it: the reference of a new installation plan. */
  readonly source: string;
  /** Sensors only: which ones the source states, null when it does not say. */
  readonly sensors?: StatedSensors | null | undefined;
  /** Sensors only: what the person chose for each of openTypes, a catalogue code or NO_MODEL. */
  readonly picks?: Picks;
  /** The store page settles the value even when the write is refused, and shows where to change it. */
  readonly settleAnyway?: boolean;
}

async function write(siteId: string, c: Confirmed): Promise<boolean> {
  if (c.fact === 'installation_date')
    return (await writeLifecycle('PUT', siteId, 'installation', { date: c.value })) === 'ok';
  const items = planOf(c);
  if (items === null) return true;
  return (await saveProposal(siteId, { proposalRef: c.source.slice(0, 100), items })) === 'ok';
}

export async function confirmStated(siteId: string, c: Confirmed) {
  // Asked again: somebody may have filled it in since the page was opened, and that value is not overwritten.
  const used = (await loadStoreFacts(siteId))?.find((f) => f.fact === c.fact)?.used;
  if (used === null && !(await write(siteId, c).catch(() => false)) && !c.settleAnyway)
    return 'notWritten' as const;
  return settleStoreFact(siteId, { fact: c.fact, value: c.value, reason: c.reason });
}

export function SensorModelField(props: {
  id: string;
  siteId: string;
  /** One of openTypes. */
  type: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  const [codes, setCodes] = useState<readonly string[]>([]);
  useEffect(() => {
    loadProposal(props.siteId).then(
      (p) => {
        setCodes(
          (p?.catalogue ?? [])
            .filter((c) => c.kind === 'sensor' && (!props.type || c.model === props.type))
            .map((c) => c.code),
        );
      },
      () => {
        setCodes([]);
      },
    );
  }, [props.siteId, props.type]);
  return (
    <SelectField
      id={props.id}
      label={props.type ? t('facts.colour', { model: props.type }) : t('facts.model')}
      value={props.value}
      options={[
        { value: '', label: t('mi.choose') },
        ...codes.map((c) => ({ value: c, label: t(`catalogue.${c}` as MessageKey) })),
        { value: NO_MODEL, label: t('facts.noModel') },
      ]}
      onChange={(e) => {
        props.onChange(e.currentTarget.value);
      }}
    />
  );
}

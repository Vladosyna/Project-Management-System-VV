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
} from './api.ts';

/** The model is not known yet: the number is confirmed, the plan is made later. */
export const NO_MODEL = 'none';

export interface Confirmed {
  readonly fact: StatedFact;
  readonly value: string;
  readonly reason: string;
  /** Which source states it: the reference of a new installation plan. */
  readonly source: string;
  /** Sensors only: the catalogue item the plan counts, or NO_MODEL. */
  readonly model: string;
  /** The store page settles the value even when the write is refused, and shows where to change it. */
  readonly settleAnyway?: boolean;
}

async function write(siteId: string, c: Confirmed): Promise<boolean> {
  if (c.fact === 'installation_date')
    return (await writeLifecycle('PUT', siteId, 'installation', { date: c.value })) === 'ok';
  if (c.model === NO_MODEL) return true;
  const items = [{ code: c.model, count: Number(c.value) }];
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
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  const [codes, setCodes] = useState<readonly string[]>([]);
  useEffect(() => {
    loadProposal(props.siteId).then(
      (p) => {
        setCodes((p?.catalogue ?? []).filter((c) => c.kind === 'sensor').map((c) => c.code));
      },
      () => {
        setCodes([]);
      },
    );
  }, [props.siteId]);
  return (
    <SelectField
      id={props.id}
      label={t('facts.model')}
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

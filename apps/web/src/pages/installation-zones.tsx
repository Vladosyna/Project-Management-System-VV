// D-82: the stores, areas and gates inside a mall, on the store's Installation section. The platform names them once it is set
// up; before that a person writes them down here, so that installation points can say where they are.
import type { InstallationZone } from '@ocs/contracts';
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, StatusChip, TextField, useI18n } from '@ocs/ui';
import { FormButton } from '../form-button.tsx';
import { planZone, withdrawZone } from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
const KINDS = ['area', 'gate'] as const;

export function InstallationZones(props: {
  siteId: string;
  zones: readonly InstallationZone[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const { t } = useI18n();
  const { siteId, zones, canEdit } = props;
  const [kind, setKind] = useState<InstallationZone['kind']>('area');
  const [name, setName] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const run = async (write: () => Promise<Outcome>) => {
    const r = await write().catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') {
      setName('');
      props.onChange();
    }
  };
  if (!canEdit && zones.length === 0) return null;
  return (
    <details open={zones.length > 0}>
      <summary>{t('zones.title', { n: String(zones.length) })}</summary>
      <p>{t('zones.intro')}</p>
      <ul>
        {zones.map((zone) => (
          <li key={zone.id}>
            {zone.name} · {t(`zones.kind.${zone.kind}`)}{' '}
            {zone.planned ? <StatusChip tone="wait">{t('zones.planned')}</StatusChip> : null}{' '}
            {zone.planned && canEdit ? (
              <Button
                variant="secondary"
                aria-label={t('zones.withdraw', { name: zone.name })}
                onClick={() => void run(() => withdrawZone(siteId, zone.id))}
              >
                {t('zones.out')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {canEdit ? (
        <FormButton label={t('zones.open')}>
          {/* Stays open: a mall has many zones. */}
          {() => (
            <Form onSubmit={() => run(() => planZone(siteId, { kind, name: name.trim() }))}>
              <SelectField
                id="zone-kind"
                label={t('zones.kind')}
                value={kind}
                options={KINDS.map((k) => ({ value: k, label: t(`zones.kind.${k}`) }))}
                onChange={(event) => {
                  setKind(event.currentTarget.value === 'gate' ? 'gate' : 'area');
                }}
              />
              <TextField
                id="zone-name"
                label={t('zones.name')}
                maxLength={200}
                value={name}
                onChange={(event) => {
                  setName(event.currentTarget.value);
                }}
              />
              <Button type="submit" variant="secondary" disabled={name.trim() === ''}>
                {t('zones.add')}
              </Button>
            </Form>
          )}
        </FormButton>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`zones.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </details>
  );
}

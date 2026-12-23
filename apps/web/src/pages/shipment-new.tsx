// D-69: a new shipment in the panel beside the list (E14). One or many stores of one client in one country, carrier, AWB,
// consignee, ETA and declared value; its devices are scanned afterwards, on the shipment itself (D-81).
import { useState } from 'react';
import { Button, CheckboxGroup, Form, SelectField, SidePanel, TextField, useI18n } from '@ocs/ui';
import { proposeShipment, type ClientSummary, type SiteSummary } from '../api.ts';
import { countryName } from '../dates.ts';
import type { RunShipment } from './shipment-panel.tsx';

const PURPOSES = ['installation', 'spares', 'replacement'] as const;
const EMPTY = {
  purpose: 'installation',
  carrier: 'DHL',
  awb: '',
  consignee: '',
  eta: '',
  amount: '',
  currency: 'EUR',
};

export function NewShipment(props: {
  clients: readonly ClientSummary[];
  sites: readonly SiteSummary[];
  run: RunShipment;
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const [place, setPlace] = useState({ clientId: '', country: '' });
  const [chosen, setChosen] = useState<string[]>([]);
  const [form, setForm] = useState(EMPTY);
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const field = (
    key: 'carrier' | 'awb' | 'consignee' | 'amount' | 'currency',
    more: { maxLength?: number } = {},
  ) => (
    <TextField
      id={`sh-${key}`}
      label={t(`shipments.${key}`)}
      value={form[key]}
      onChange={set(key)}
      {...more}
    />
  );
  const save = async () => {
    const r = await props.run(() =>
      proposeShipment({
        carrier: form.carrier.trim(),
        awb: form.awb.trim(),
        purpose: form.purpose,
        countryCode: country,
        consignee: form.consignee.trim(),
        ...(form.eta ? { eta: form.eta } : {}),
        ...(form.amount
          ? { declared: { amount: form.amount.trim(), currency: form.currency.trim().toUpperCase() } }
          : {}),
        items: chosen.map((siteId) => ({ siteId })),
      }),
    );
    if (r === 'ok') props.onSaved();
  };

  // One shipment goes to one country, for stores of one client.
  const clientId = place.clientId || (props.clients[0]?.id ?? '');
  const ofClient = props.sites.filter((s) => s.clientId === clientId && s.status !== 'closed');
  const countries = [...new Set(ofClient.map((s) => s.countryCode))].sort();
  const country = countries.includes(place.country) ? place.country : (countries[0] ?? '');
  const stores = ofClient.filter((s) => s.countryCode === country);
  const pick = (next: Partial<typeof place>) => {
    setPlace({ clientId, country, ...next });
    setChosen([]);
  };
  return (
    <SidePanel title={t('shipments.new')} onClose={props.onClose}>
      <Form onSubmit={save}>
        <SelectField
          id="sh-client"
          label={t('installationCosts.client')}
          value={clientId}
          options={props.clients.map((c) => ({ value: c.id, label: c.name }))}
          onChange={(e) => {
            pick({ clientId: e.currentTarget.value });
          }}
        />
        <SelectField
          id="sh-country"
          label={t('installationCosts.country')}
          value={country}
          options={countries.map((c) => ({ value: c, label: countryName(c, language) }))}
          onChange={(e) => {
            pick({ country: e.currentTarget.value });
          }}
        />
        <CheckboxGroup
          legend={t('shipments.stores', { n: String(chosen.length) })}
          options={stores.map((s) => ({ id: s.id, label: `${s.projectId} · ${s.name}` }))}
          value={chosen}
          onChange={setChosen}
        />
        {stores.length > 1 ? (
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setChosen(chosen.length === stores.length ? [] : stores.map((s) => s.id));
              }}
            >
              {t(chosen.length === stores.length ? 'shipments.noStores' : 'shipments.allStores')}
            </Button>
          </div>
        ) : null}
        <SelectField
          id="sh-purpose"
          label={t('shipments.purpose')}
          value={form.purpose}
          options={PURPOSES.map((p) => ({ value: p, label: t(`shipments.purpose.${p}`) }))}
          onChange={set('purpose')}
        />
        {field('carrier')}
        {field('awb')}
        {field('consignee')}
        <TextField
          id="sh-eta"
          type="date"
          label={t('shipments.eta')}
          value={form.eta}
          onChange={set('eta')}
        />
        {field('amount')}
        {field('currency', { maxLength: 3 })}
        <p>{t('shipments.devicesNext')}</p>
        <Button type="submit" disabled={chosen.length === 0}>
          {t('shipments.save')}
        </Button>
      </Form>
    </SidePanel>
  );
}

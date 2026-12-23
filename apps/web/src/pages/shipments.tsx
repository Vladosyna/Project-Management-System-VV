// /shipments — E14 (D-34 N3): every shipment, open ones first — carrier, AWB, status, ETA, stores, devices, declared
// value, consignee. A person confirms a proposed shipment (an AI agent cannot) and records the day it arrived (R2 then
// clears). New shipment: one or many stores of one client and country, carrier, AWB, consignee, ETA, declared
// value. Carrier tracking updates status and ETA on its own (E14 AC2). Internal only. Every string is an i18n key.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  CheckboxGroup,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  confirmShipment,
  confirmShipmentArrival,
  loadPortfolio,
  loadShipments,
  proposeShipment,
  type ClientSummary,
  type ShipmentRow,
  type SiteSummary,
} from '../api.ts';
import { FactoryList } from './factory-list.tsx';
import { ShipmentPacking } from './shipment-packing.tsx';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { dayLabel } from '../dates.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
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
/** D-80: said, never a blocker: the codes may follow. Spares may be parts without one. */
const lacksCode = (r: ShipmentRow) => r.purpose !== 'spares' && r.devices === 0;
const today = () => new Date().toISOString().slice(0, 10);

export function ShipmentsPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<ShipmentRow[] | 'forbidden' | null>(null);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [place, setPlace] = useState({ clientId: '', country: '' });
  const [chosen, setChosen] = useState<string[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [reload, setReload] = useState(0);
  const [failed, setFailed] = useState(false);
  const [packing, setPacking] = useState('');
  /** The declared value of a proposal that came without it, given with the confirmation. */
  const [declared, setDeclared] = useState<Record<string, { amount: string; currency: string }>>({});
  const declaredOf = (id: string) => declared[id] ?? { amount: '', currency: 'EUR' };
  useEffect(() => {
    Promise.all([loadShipments(), loadPortfolio()]).then(
      ([r, p]) => {
        setRows(r ?? 'forbidden');
        setSites(p.sites);
        setClients(p.clients);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  }, [reload]);
  const run = async (write: () => Promise<Outcome>) => {
    setOutcome(null);
    try {
      const r = await write();
      setOutcome(r);
      if (r === 'ok') setReload((n) => n + 1);
      return r;
    } catch {
      setOutcome('failed');
      return 'failed';
    }
  };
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
    const r = await run(() =>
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
    if (r === 'ok') {
      setForm(EMPTY);
      setChosen([]);
    }
  };

  // One shipment goes to one country, for stores of one client.
  const clientId = place.clientId || (clients[0]?.id ?? '');
  const ofClient = sites.filter((s) => s.clientId === clientId && s.status !== 'closed');
  const countries = [...new Set(ofClient.map((s) => s.countryCode))].sort();
  const country = countries.includes(place.country) ? place.country : (countries[0] ?? '');
  const stores = ofClient.filter((s) => s.countryCode === country);
  const pick = (next: Partial<typeof place>) => {
    setPlace({ clientId, country, ...next });
    setChosen([]);
  };
  const opened = Array.isArray(rows) ? rows.find((r) => r.id === packing) : undefined;
  return (
    <>
      <PageHeader eyebrow={`/ ${t('shipments.title')}`} title={t('shipments.title')} />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      <Card title={t('shipments.list')} titleId="sh-list">
        {failed ? (
          <LoadFailed
            onRetry={() => {
              setReload((n) => n + 1);
            }}
          />
        ) : null}
        {rows === null && !failed ? <p>{t('common.loading')}</p> : null}
        {rows === 'forbidden' ? <p>{t('shipments.noAccess')}</p> : null}
        {Array.isArray(rows) && rows.length === 0 ? <p>{t('shipments.none')}</p> : null}
        {Array.isArray(rows) && rows.length > 0 ? (
          <table className="ocs-table">
            <thead>
              <tr>
                {(['awb', 'status', 'eta', 'stores', 'declared', 'consignee', 'next'] as const).map((c) => (
                  <th key={c} scope="col">
                    {t(`shipments.col.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.carrier} {r.awb}
                    {r.purpose === 'installation' ? '' : ` · ${t(`shipments.purpose.${r.purpose}`)}`}
                    {/* In the first column: on a phone the last one is off the screen, and devices are scanned with a phone. */}
                    {!r.confirmed || lacksCode(r) || packing === r.id ? (
                      <div>
                        <Button
                          variant="secondary"
                          onClick={() => {
                            setPacking(packing === r.id ? '' : r.id);
                          }}
                        >
                          {t('packing.open')}
                        </Button>
                      </div>
                    ) : null}
                  </td>
                  <td>
                    {t(`shipments.status.${r.status}`)}
                    {r.customsIssue ? ` — ${r.customsIssue}` : ''}
                    {r.trackedAt ? (
                      <div className="ui-caption ocs-muted">
                        {t('shipments.tracked', { at: r.trackedAt.slice(0, 16).replace('T', ' ') })}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    {r.deliveredOn
                      ? t('shipments.deliveredOn', { date: dayLabel(r.deliveredOn, language) })
                      : r.eta
                        ? dayLabel(r.eta, language)
                        : '—'}
                  </td>
                  <td>
                    {r.stores.join(', ')}
                    {r.devices > 0 ? ` · ${t('shipments.devices', { n: String(r.devices) })}` : ''}
                    {lacksCode(r) ? <span className="ocs-muted"> · {t('packing.noCode')}</span> : null}
                    {r.notLinked > 0 ? (
                      <StatusChip tone="risk">
                        {t('packing.idMissing', { n: String(r.notLinked) })}
                      </StatusChip>
                    ) : null}
                    {r.withoutMac > 0 ? (
                      <StatusChip tone="risk">
                        {t('packing.macMissing', { n: String(r.withoutMac) })}
                      </StatusChip>
                    ) : null}
                  </td>
                  <td>
                    {r.declared ? (
                      `${r.declared.amount} ${r.declared.currency}`
                    ) : r.confirmed ? (
                      '—'
                    ) : (
                      <>
                        <TextField
                          id={`sh-declared-${r.id}`}
                          label={t('shipments.amount')}
                          value={declaredOf(r.id).amount}
                          onChange={(e) => {
                            const amount = e.currentTarget.value;
                            setDeclared((d) => ({ ...d, [r.id]: { ...declaredOf(r.id), amount } }));
                          }}
                        />
                        <TextField
                          id={`sh-currency-${r.id}`}
                          label={t('shipments.currency')}
                          maxLength={3}
                          value={declaredOf(r.id).currency}
                          onChange={(e) => {
                            const currency = e.currentTarget.value.toUpperCase();
                            setDeclared((d) => ({ ...d, [r.id]: { ...declaredOf(r.id), currency } }));
                          }}
                        />
                      </>
                    )}
                  </td>
                  <td>{r.consignee}</td>
                  <td>
                    {!r.confirmed ? (
                      <Button
                        variant="secondary"
                        disabled={!r.declared && !declaredOf(r.id).amount.trim()}
                        onClick={() =>
                          void run(() =>
                            confirmShipment(
                              r.id,
                              r.declared
                                ? undefined
                                : { ...declaredOf(r.id), amount: declaredOf(r.id).amount.trim() },
                            ),
                          )
                        }
                      >
                        {r.proposedVia === 'ai' ? t('shipments.confirmAi') : t('shipments.confirm')}
                      </Button>
                    ) : r.deliveredOn === null ? (
                      <Button
                        variant="secondary"
                        onClick={() => void run(() => confirmShipmentArrival(r.id, today()))}
                      >
                        {t('shipments.arrivedToday')}
                      </Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
        {opened ? (
          <ShipmentPacking
            key={opened.id}
            shipment={opened}
            stores={sites.filter(
              (s) =>
                opened.siteIds.includes(s.id) ||
                (s.countryCode === opened.countryCode &&
                  s.status !== 'closed' &&
                  clients.find((c) => c.id === s.clientId)?.shortCode === opened.clientCode),
            )}
            onDone={() => {
              setReload((n) => n + 1);
            }}
          />
        ) : null}
        {outcome ? (
          <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
            {t(`shipments.outcome.${outcome}`)}
          </FormMessage>
        ) : null}
      </Card>
      <Card title={t('shipments.new')} titleId="sh-new">
        <Form onSubmit={save}>
          <SelectField
            id="sh-client"
            label={t('installationCosts.client')}
            value={clientId}
            options={clients.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(e) => {
              pick({ clientId: e.currentTarget.value });
            }}
          />
          <SelectField
            id="sh-country"
            label={t('installationCosts.country')}
            value={country}
            options={countries.map((c) => ({ value: c, label: c }))}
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
      </Card>
      <Card title={t('factoryList.title')} titleId="sh-factory">
        <FactoryList />
      </Card>
    </>
  );
}

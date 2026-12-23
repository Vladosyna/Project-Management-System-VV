// /shipments — E14 (D-34 N3): every shipment, open ones first — carrier, AWB, status, ETA, stores, devices, declared
// value, consignee. A person confirms a proposed shipment (an AI agent cannot) and records the day it arrived (R2 then
// clears). New shipment: one or many stores of one client and country, carrier, AWB, consignee, ETA, declared
// value. Carrier tracking updates status and ETA on its own (E14 AC2). Internal only. Every string is an i18n key.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  FormMessage,
  LoadFailed,
  PageHeader,
  SidePanel,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import {
  confirmShipment,
  confirmShipmentArrival,
  loadPortfolio,
  loadShipments,
  type ClientSummary,
  type ShipmentRow,
  type SiteSummary,
} from '../api.ts';
import { FactoryList } from './factory-list.tsx';
import { NewShipment } from './shipment-new.tsx';
import { ShipmentPacking } from './shipment-packing.tsx';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { dayLabel } from '../dates.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
/** D-80: said, never a blocker: the codes may follow. Spares may be parts without one. */
const lacksCode = (r: ShipmentRow) => r.purpose !== 'spares' && r.devices === 0;
const today = () => new Date().toISOString().slice(0, 10);

export function ShipmentsPage() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<ShipmentRow[] | 'forbidden' | null>(null);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [side, setSide] = useState<'new' | 'factory' | null>(null);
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
  const close = () => {
    setSide(null);
  };
  const opened = Array.isArray(rows) ? rows.find((r) => r.id === packing) : undefined;
  return (
    <>
      <PageHeader
        eyebrow={`/ ${t('shipments.title')}`}
        title={t('shipments.title')}
        actions={
          <>
            <Button
              onClick={() => {
                setSide('factory');
              }}
            >
              {t('factoryList.title')}
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setSide('new');
              }}
            >
              {t('shipments.new')}
            </Button>
          </>
        }
      />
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
      {side === 'new' ? (
        <NewShipment clients={clients} sites={sites} run={run} onSaved={close} onClose={close} />
      ) : null}
      {side === 'factory' ? (
        <SidePanel title={t('factoryList.title')} onClose={close}>
          <FactoryList />
        </SidePanel>
      ) : null}
    </>
  );
}

// /installer-stock — D-59: what each installer holds and has on its way, per item; the latest entries; and a form to record
// one. The ledger is never edited: a mistake is an adjustment with its reason. Staff only.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  TextField,
  useI18n,
} from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import {
  installerWrite,
  loadInstallerPartners,
  loadInstallerStock,
  loadPortfolio,
  type InstallerStock,
  type SiteSummary,
} from '../api.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';
import { COMMERCIAL_TABS, SectionTabs } from '../section-tabs.tsx';
import { WithPanel } from '../with-panel.tsx';

const KINDS = ['in_transit', 'received', 'used', 'adjusted'] as const;
const EMPTY = { partnerId: '', itemCode: '', kind: 'received', quantity: '', siteId: '', reason: '' };
type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed';

export function InstallerStockPage() {
  const { t, language } = useI18n();
  const [data, setData] = useState<InstallerStock | 'failed' | 'forbidden' | null>(null);
  const [partners, setPartners] = useState<{ id: string; name: string }[]>([]);
  const [sites, setSites] = useState<readonly SiteSummary[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadInstallerStock().then(setData, () => {
      setData('failed');
    });
  }, [version]);
  useEffect(() => {
    void Promise.all([
      loadPart(loadInstallerPartners(), []),
      loadPart(loadPortfolio(), { clients: [], sites: [] }),
    ]).then(([p, s]) => {
      setPartners(p.value);
      setSites(s.value.sites);
    });
  }, []);
  const item = (code: string) => t(`catalogue.${code}` as MessageKey);
  const kind = (k: string) => t(`installerStock.kind.${k}` as MessageKey);
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const save = async () => {
    const { siteId, reason, quantity, ...rest } = form;
    const input = {
      ...rest,
      quantity: Number(quantity),
      ...(form.kind === 'used' ? { siteId } : {}),
      ...(reason.trim() ? { reason } : {}),
    };
    const r = await installerWrite('installer-stock', input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') {
      setForm({ ...form, quantity: '', reason: '' });
      reload();
    }
  };
  const none = { value: '', label: '—' };
  return (
    <>
      <PageHeader
        eyebrow=""
        title={t('installerStock.title')}
        actions={
          data !== null && typeof data !== 'string' ? (
            <Button
              variant="primary"
              onClick={() => {
                setForm(EMPTY);
                setOutcome(null);
                setOpen(true);
              }}
            >
              {t('installerStock.record')}
            </Button>
          ) : null
        }
      />
      <SectionTabs tabs={COMMERCIAL_TABS} section="commercial" />
      <p className="ocs-page-note">{t('installerStock.intro')}</p>
      {data === null ? <p>{t('common.loading')}</p> : null}
      {data === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {data === 'forbidden' ? <p>{t('installerStock.noAccess')}</p> : null}
      {data === null || typeof data === 'string' ? null : (
        <WithPanel
          open={open}
          title={t('installerStock.record')}
          onClose={() => {
            setOpen(false);
          }}
          panel={
            <>
              {outcome ? (
                <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                  {t(`installerStock.outcome.${outcome}`)}
                </FormMessage>
              ) : null}
              <Form onSubmit={save}>
                <SelectField
                  id="is-partner"
                  label={t('installerStock.partner')}
                  value={form.partnerId}
                  options={[none, ...partners.map((p) => ({ value: p.id, label: p.name }))]}
                  onChange={set('partnerId')}
                />
                <SelectField
                  id="is-item"
                  label={t('installerStock.item')}
                  value={form.itemCode}
                  options={[none, ...data.items.map((c) => ({ value: c, label: item(c) }))]}
                  onChange={set('itemCode')}
                />
                <SelectField
                  id="is-kind"
                  label={t('installerStock.what')}
                  value={form.kind}
                  options={KINDS.map((k) => ({ value: k, label: kind(k) }))}
                  onChange={set('kind')}
                />
                <TextField
                  id="is-quantity"
                  type="number"
                  label={t(form.kind === 'adjusted' ? 'installerStock.change' : 'installerStock.quantity')}
                  value={form.quantity}
                  onChange={set('quantity')}
                />
                {form.kind === 'used' ? (
                  <SelectField
                    id="is-site"
                    label={t('installerStock.store')}
                    value={form.siteId}
                    options={[
                      none,
                      ...sites.map((s) => ({ value: s.id, label: `${s.projectId} · ${s.name}` })),
                    ]}
                    onChange={set('siteId')}
                  />
                ) : null}
                <TextField
                  id="is-reason"
                  label={t(form.kind === 'adjusted' ? 'installerStock.reason' : 'installerStock.note')}
                  value={form.reason}
                  onChange={set('reason')}
                />
                <Button type="submit">{t('installerStock.save')}</Button>
              </Form>
            </>
          }
        >
          {data.balances.length === 0 ? (
            <p>{t('installerStock.none')}</p>
          ) : (
            <DataTable
              caption={t('installerStock.balances')}
              rows={data.balances}
              rowId={(b) => `${b.partnerId}:${b.itemCode}`}
              groupOf={(b) => b.partner}
              columns={[
                {
                  key: 'item',
                  label: t('installerStock.item'),
                  phone: 'title',
                  render: (b) => item(b.itemCode),
                },
                {
                  key: 'onHand',
                  label: t('installerStock.onHand'),
                  align: 'end',
                  sortValue: (b) => b.onHand,
                  render: (b) => b.onHand,
                },
                {
                  key: 'inTransit',
                  label: t('installerStock.kind.in_transit'),
                  align: 'end',
                  sortValue: (b) => b.inTransit,
                  render: (b) => b.inTransit,
                },
              ]}
            />
          )}
          {data.recent.length === 0 ? null : (
            <Card title={t('installerStock.recent')} titleId="installer-stock-recent">
              <ul className="ocs-facts ui-table">
                {data.recent.map((e) => (
                  <li key={e.id}>
                    <span>
                      {e.partner}: {kind(e.kind)} {e.quantity > 0 ? '+' : ''}
                      {e.quantity} × {item(e.itemCode)} {e.projectId} {e.reason}
                    </span>
                    <span className="ui-caption ocs-muted">
                      {dayLabel(e.recordedAt.slice(0, 10), language)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </WithPanel>
      )}
    </>
  );
}

// On /installers: I1 (D-58): the terms agreed with each installer and what is open against them: confirmed invoices
// without a payment request, over the credit limit or past the payment days. New terms replace the old ones. Staff only.
import { useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import { installerWrite, loadInstallerTerms, type InstallerTerms } from '../api.ts';
import { dayLabel } from '../dates.ts';
import { WithPanel } from '../with-panel.tsx';

const EMPTY = {
  partnerId: '',
  currency: 'EUR',
  creditLimit: '',
  paymentDays: '',
  advancePercent: '',
  cancellationRule: '',
  standbyRule: '',
  validFrom: '',
  sourceRef: '',
};
type Key = keyof typeof EMPTY;
const NUMBERS: readonly Key[] = ['creditLimit', 'paymentDays', 'advancePercent'];
type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed';

export function InstallerTermsPart({ only }: { only: { id: string } | undefined }) {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<InstallerTerms[] | 'failed' | 'forbidden' | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadInstallerTerms().then(setRows, () => {
      setRows('failed');
    });
  }, [version]);
  const set = (key: Key) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const save = async () => {
    const filled = Object.entries(form).filter(([, v]) => v.trim() !== '');
    const input = Object.fromEntries(
      filled.map(([k, v]) => [k, NUMBERS.includes(k as Key) ? Number(v) : v.trim()]),
    );
    const r = await installerWrite('installer-terms', input).catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    setForm(EMPTY);
    setOpen(false);
    reload();
  };
  /** The form starts from the terms in force, so a change does not drop the rest. */
  const change = (r: InstallerTerms) => {
    const now = r.terms;
    const text = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));
    setOutcome(null);
    setForm({
      ...EMPTY,
      partnerId: r.partnerId,
      currency: now?.currency ?? EMPTY.currency,
      creditLimit: text(now?.creditLimit),
      paymentDays: text(now?.paymentDays),
      advancePercent: text(now?.advancePercent),
      cancellationRule: text(now?.cancellationRule),
      standbyRule: text(now?.standbyRule),
    });
    setOpen(true);
  };
  const field = (key: Key, type = 'text') => (
    <TextField
      id={`it-${key}`}
      type={type}
      label={t(`installerTerms.${key}`)}
      value={form[key]}
      onChange={set(key)}
    />
  );
  return (
    <section aria-labelledby="installerTerms-title" className="ocs-stack">
      <div className="ocs-page-header">
        <h2 id="installerTerms-title" className="ui-heading">
          {t('installerTerms.title')}
        </h2>
        {Array.isArray(rows) ? (
          <Button
            variant="primary"
            onClick={() => {
              setForm({ ...EMPTY, partnerId: only?.id ?? '' });
              setOutcome(null);
              setOpen(true);
            }}
          >
            {t('installerTerms.record')}
          </Button>
        ) : null}
      </div>
      <p className="ocs-page-note">{t('installerTerms.intro')}</p>
      {rows === null ? <p>{t('common.loading')}</p> : null}
      {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {rows === 'forbidden' ? <p>{t('installerTerms.noAccess')}</p> : null}
      {Array.isArray(rows) ? (
        <WithPanel
          open={open}
          title={t('installerTerms.record')}
          onClose={() => {
            setOpen(false);
          }}
          panel={
            <>
              {outcome ? (
                <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                  {t(`installerTerms.outcome.${outcome}`)}
                </FormMessage>
              ) : null}
              <Form onSubmit={save}>
                <SelectField
                  id="it-partnerId"
                  label={t('installerTerms.partnerId')}
                  value={form.partnerId}
                  options={[
                    { value: '', label: '—' },
                    ...rows.map((r) => ({ value: r.partnerId, label: r.partner })),
                  ]}
                  onChange={set('partnerId')}
                />
                {field('currency')}
                {field('creditLimit', 'number')}
                {field('paymentDays', 'number')}
                {field('advancePercent', 'number')}
                {field('cancellationRule')}
                {field('standbyRule')}
                {field('validFrom', 'date')}
                {field('sourceRef')}
                <Button type="submit">{t('installerTerms.save')}</Button>
              </Form>
            </>
          }
        >
          {rows.length === 0 ? <p>{t('installerTerms.none')}</p> : null}
          {rows.length > 0 ? (
            <DataTable
              caption={t('installerTerms.title')}
              rows={rows.filter((r) => !only || r.partnerId === only.id)}
              rowId={(r) => r.partnerId}
              columns={[
                {
                  key: 'partner',
                  label: t('installerTerms.partnerId'),
                  phone: 'title',
                  render: (r) => r.partner,
                },
                {
                  key: 'limit',
                  label: t('installerTerms.creditLimit'),
                  align: 'end',
                  render: (r) => (r.terms?.creditLimit ? `${r.terms.creditLimit} ${r.terms.currency}` : '—'),
                },
                {
                  key: 'open',
                  label: t('installerTerms.open'),
                  align: 'end',
                  render: (r) =>
                    r.terms && r.open ? (
                      <>
                        {r.open.amount} {r.terms.currency}{' '}
                        {r.open.overLimit ? (
                          <StatusChip tone="breach">{t('installerTerms.overLimit')}</StatusChip>
                        ) : null}
                        {r.open.otherCurrency.length > 0 ? (
                          <div>
                            {t('installerTerms.otherCurrency', { refs: r.open.otherCurrency.join(', ') })}
                          </div>
                        ) : null}
                      </>
                    ) : (
                      '—'
                    ),
                },
                {
                  key: 'days',
                  label: t('installerTerms.paymentDays'),
                  render: (r) => (
                    <>
                      {r.terms?.paymentDays ?? '—'}{' '}
                      {r.open && r.open.overdue.length > 0 ? (
                        <StatusChip tone="risk">
                          {t('installerTerms.overdue', { refs: r.open.overdue.join(', ') })}
                        </StatusChip>
                      ) : null}
                    </>
                  ),
                },
                {
                  key: 'rules',
                  label: t('installerTerms.rules'),
                  render: (r) =>
                    [
                      r.terms?.advancePercent
                        ? `${t('installerTerms.advancePercent')}: ${r.terms.advancePercent}`
                        : null,
                      r.terms?.cancellationRule,
                      r.terms?.standbyRule,
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—',
                },
                {
                  key: 'source',
                  label: t('installerTerms.sourceRef'),
                  render: (r) =>
                    r.terms ? `${r.terms.sourceRef ?? '—'}, ${dayLabel(r.terms.validFrom, language)}` : '—',
                },
                {
                  key: 'change',
                  label: t('installerTerms.change'),
                  render: (r) => (
                    <Button
                      size="sm"
                      onClick={() => {
                        change(r);
                      }}
                    >
                      {t('installerTerms.change')}
                    </Button>
                  ),
                },
              ]}
            />
          ) : null}
        </WithPanel>
      ) : null}
    </section>
  );
}

// /capabilities — the capability matrix (January roadmap, D-34 C9): what each device model can do, by feature, with the
// evidence and the person who answers for it. One answer per question; a new one that differs says why (R21). Staff only.
import { useEffect, useState } from 'react';
import {
  Button,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  PageHeader,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
} from '@ocs/ui';
import { installerWrite, loadCapabilities, loadStaff, type Capability, type StaffMember } from '../api.ts';
import { Day } from '../day.tsx';
import { loadPart } from '../load-part.ts';
import { dayLabel } from '../dates.ts';
import { WithPanel } from '../with-panel.tsx';

const STATUSES = ['available', 'beta', 'roadmap', 'not_possible'] as const;
export const CAPABILITY_TONE = {
  available: 'ok',
  beta: 'risk',
  roadmap: 'wait',
  not_possible: 'breach',
} as const;
const FIELDS = ['feature', 'model', 'firmware', 'algorithmVersion', 'countryCode'] as const;
const EMPTY = {
  feature: '',
  model: '',
  firmware: '',
  algorithmVersion: '',
  countryCode: '',
  status: 'available',
  note: '',
  evidence: '',
  ownerId: '',
  answeredOn: '',
  changeReason: '',
};
type Key = keyof typeof EMPTY;
type Outcome = Awaited<ReturnType<typeof installerWrite>> | 'failed';

export function KnowledgePage({ canRecord }: { canRecord: boolean }) {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<Capability[] | 'failed' | 'forbidden' | null>(null);
  const [staff, setStaff] = useState<readonly StaffMember[]>([]);
  const [filter, setFilter] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [open, setOpen] = useState(false);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadCapabilities().then(setRows, () => {
      setRows('failed');
    });
  }, [version]);
  useEffect(() => {
    void loadPart(loadStaff(), undefined).then((r) => {
      setStaff(r.value ?? []);
    });
  }, []);
  const set = (key: Key) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const save = async () => {
    const filled = Object.fromEntries(Object.entries(form).filter(([, v]) => v.trim() !== ''));
    const r = await installerWrite('capabilities', filled).catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    setForm(EMPTY);
    setOpen(false);
    reload();
  };
  /** The form starts from the answer in force; only what changed is typed again. */
  const change = (c: Capability) => {
    setOutcome(null);
    setForm({
      ...EMPTY,
      feature: c.feature,
      model: c.model,
      firmware: c.firmware ?? '',
      algorithmVersion: c.algorithmVersion ?? '',
      countryCode: c.countryCode ?? '',
      status: c.status,
      note: c.note ?? '',
      ownerId: c.ownerId,
    });
    setOpen(true);
  };
  const field = (key: Key, type = 'text') => (
    <TextField
      id={`cap-${key}`}
      type={type}
      label={t(`knowledge.${key}`)}
      value={form[key]}
      onChange={set(key)}
    />
  );
  const wanted = filter.trim().toLowerCase();
  const shown = Array.isArray(rows)
    ? rows.filter((r) => FIELDS.some((f) => (r[f] ?? '').toLowerCase().includes(wanted)))
    : [];
  return (
    <>
      <PageHeader
        eyebrow={t('nav.knowledge')}
        title={t('knowledge.title')}
        actions={
          canRecord && Array.isArray(rows) ? (
            <Button
              variant="primary"
              onClick={() => {
                setForm(EMPTY);
                setOutcome(null);
                setOpen(true);
              }}
            >
              {t('knowledge.record')}
            </Button>
          ) : null
        }
      />
      <p>{t('knowledge.intro')}</p>
      {rows === null ? <p>{t('common.loading')}</p> : null}
      {rows === 'failed' ? <LoadFailed onRetry={reload} /> : null}
      {rows === 'forbidden' ? <p>{t('knowledge.noAccess')}</p> : null}
      {Array.isArray(rows) ? (
        <WithPanel
          open={open}
          title={t('knowledge.record')}
          onClose={() => {
            setOpen(false);
          }}
          panel={
            <>
              {outcome ? (
                <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
                  {t(`knowledge.outcome.${outcome}`)}
                </FormMessage>
              ) : null}
              <Form onSubmit={save}>
                {field('feature')}
                {field('model')}
                {field('firmware')}
                {field('algorithmVersion')}
                {field('countryCode')}
                <SelectField
                  id="cap-status"
                  label={t('knowledge.status')}
                  value={form.status}
                  options={STATUSES.map((s) => ({ value: s, label: t(`knowledge.status.${s}`) }))}
                  onChange={set('status')}
                />
                {field('note')}
                {field('evidence')}
                {field('answeredOn', 'date')}
                <SelectField
                  id="cap-ownerId"
                  label={t('knowledge.ownerId')}
                  value={form.ownerId}
                  options={[{ value: '', label: '—' }, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
                  onChange={set('ownerId')}
                />
                {field('changeReason')}
                <Button
                  type="submit"
                  disabled={[form.feature, form.model, form.evidence, form.answeredOn, form.ownerId].some(
                    (v) => v.trim() === '',
                  )}
                >
                  {t('knowledge.save')}
                </Button>
              </Form>
            </>
          }
        >
          <TextField
            id="cap-filter"
            label={t('knowledge.filter')}
            value={filter}
            onChange={(e) => {
              setFilter(e.currentTarget.value);
            }}
          />
          {shown.length === 0 ? (
            <p>{t(rows.length === 0 ? 'knowledge.none' : 'knowledge.notAnswered')}</p>
          ) : (
            <DataTable
              caption={t('knowledge.title')}
              rows={shown}
              rowId={(r) => r.id}
              columns={[
                {
                  key: 'feature',
                  label: t('knowledge.feature'),
                  phone: 'title',
                  render: (r) => r.feature,
                },
                {
                  key: 'where',
                  label: t('knowledge.where'),
                  render: (r) =>
                    [r.model, r.firmware, r.algorithmVersion, r.countryCode].filter(Boolean).join(' · '),
                },
                {
                  key: 'status',
                  label: t('knowledge.status'),
                  render: (r) => (
                    <>
                      <StatusChip tone={CAPABILITY_TONE[r.status]}>
                        {t(`knowledge.status.${r.status}`)}
                      </StatusChip>{' '}
                      {r.note}
                    </>
                  ),
                },
                {
                  key: 'evidence',
                  label: t('knowledge.evidence'),
                  render: (r) => (
                    <>
                      <Day on={r.answeredOn} />, {r.owner ?? '—'}: {r.evidence}
                      {r.earlier.map((e, n) => (
                        <div key={n} className="ocs-muted">
                          {t('knowledge.earlier', {
                            status: t(`knowledge.status.${e.status}`),
                            date: dayLabel(e.answeredOn, language),
                          })}
                        </div>
                      ))}
                      {r.changeReason ? <div className="ocs-muted">{r.changeReason}</div> : null}
                    </>
                  ),
                },
                ...(canRecord
                  ? [
                      {
                        key: 'change',
                        label: t('knowledge.change'),
                        render: (r: Capability) => (
                          <Button
                            variant="quiet"
                            onClick={() => {
                              change(r);
                            }}
                          >
                            {t('knowledge.change')}
                          </Button>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          )}
        </WithPanel>
      ) : null}
    </>
  );
}

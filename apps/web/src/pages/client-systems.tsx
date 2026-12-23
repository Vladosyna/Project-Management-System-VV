// Admin → Client systems (I6, D-58): who of us holds which role in which client system, what ends or belongs to somebody
// who left first (R45). Record, extend, give back; never a password or token (SOP-DEL-04 §4). Staff only.
import { useEffect, useState } from 'react';
import {
  Button,
  Card,
  DataTable,
  Form,
  FormMessage,
  LoadFailed,
  SelectField,
  StatusChip,
  TextField,
  useI18n,
  type StatusTone,
} from '@ocs/ui';
import {
  changeSystemAccess,
  loadPortfolio,
  loadStaff,
  loadSystemAccess,
  recordSystemAccess,
  type StaffMember,
  type SystemAccess,
  type ClientSummary,
} from '../api.ts';
import { dayLabel } from '../dates.ts';
import { loadPart } from '../load-part.ts';

const TONE: Record<SystemAccess['state'], StatusTone> = {
  holder_left: 'breach',
  expired: 'breach',
  expiring: 'risk',
  held: 'ok',
  revoked: 'wait',
};
const today = () => new Date().toISOString().slice(0, 10);
const EMPTY = { clientId: '', system: '', role: '', holderId: '', grantedOn: '', expiresOn: '', note: '' };
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';

export function ClientSystems() {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<SystemAccess[] | 'failed' | 'forbidden' | null>(null);
  const [clients, setClients] = useState<readonly ClientSummary[]>([]);
  const [staff, setStaff] = useState<readonly StaffMember[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [until, setUntil] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  const reload = () => {
    setVersion((n) => n + 1);
  };
  useEffect(() => {
    loadSystemAccess().then(setRows, () => {
      setRows('failed');
    });
  }, [version]);
  useEffect(() => {
    void Promise.all([loadPart(loadPortfolio(), { clients: [], sites: [] }), loadPart(loadStaff(), [])]).then(
      ([p, s]) => {
        setClients(p.value.clients);
        setStaff(s.value);
      },
    );
  }, []);
  if (rows === null) return <p>{t('common.loading')}</p>;
  if (rows === 'failed') return <LoadFailed onRetry={reload} />;
  if (rows === 'forbidden') return <p>{t('clientSystems.noAccess')}</p>;
  const run = async (write: Promise<Outcome>, after?: () => void) => {
    const r = await write.catch(() => 'failed' as const);
    setOutcome(r);
    if (r !== 'ok') return;
    after?.();
    reload();
  };
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value });
  };
  const record = () => {
    const { expiresOn, note, ...rest } = form;
    const input = { ...rest, ...(expiresOn ? { expiresOn } : {}), ...(note.trim() ? { note } : {}) };
    return run(recordSystemAccess(input), () => {
      setForm(EMPTY);
    });
  };
  const none = { value: '', label: '—' };
  const text = (key: 'system' | 'role' | 'note' | 'grantedOn' | 'expiresOn', type = 'text') => (
    <TextField
      id={`cs-${key}`}
      type={type}
      label={t(`clientSystems.${key}`)}
      value={form[key]}
      onChange={set(key)}
    />
  );
  return (
    <>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`clientSystems.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      {rows.length === 0 ? (
        <p>{t('clientSystems.none')}</p>
      ) : (
        <DataTable
          caption={t('clientSystems.title')}
          rows={rows}
          rowId={(r) => r.id}
          columns={[
            {
              key: 'system',
              label: t('clientSystems.system'),
              phone: 'title',
              render: (r) => `${r.clientCode} · ${r.system}`,
            },
            { key: 'role', label: t('clientSystems.role'), render: (r) => r.role },
            { key: 'holder', label: t('clientSystems.holderId'), render: (r) => r.holder ?? '—' },
            {
              key: 'expires',
              label: t('clientSystems.expiresOn'),
              sortValue: (r) => r.expiresOn ?? '9',
              render: (r) => (r.expiresOn ? dayLabel(r.expiresOn, language) : '—'),
            },
            {
              key: 'state',
              label: t('clientSystems.state'),
              render: (r) => (
                <StatusChip tone={TONE[r.state]}>{t(`clientSystems.state.${r.state}`)}</StatusChip>
              ),
            },
            {
              key: 'change',
              label: t('clientSystems.change'),
              render: (r) =>
                r.state === 'revoked' ? null : (
                  <>
                    <input
                      type="date"
                      aria-label={`${t('clientSystems.newEnd')}: ${r.system}, ${r.role}`}
                      value={until[r.id] ?? ''}
                      onChange={(e) => {
                        setUntil({ ...until, [r.id]: e.currentTarget.value });
                      }}
                    />{' '}
                    <Button
                      size="sm"
                      disabled={!until[r.id]}
                      onClick={() =>
                        void run(changeSystemAccess(r.id, 'extend', { expiresOn: until[r.id] ?? '' }))
                      }
                    >
                      {t('clientSystems.extend')}
                    </Button>{' '}
                    <Button
                      size="sm"
                      variant="quiet"
                      onClick={() => void run(changeSystemAccess(r.id, 'revoke', { revokedOn: today() }))}
                    >
                      {t('clientSystems.giveBack')}
                    </Button>
                  </>
                ),
            },
          ]}
        />
      )}
      <Card title={t('clientSystems.record')} titleId="client-systems-record">
        <Form onSubmit={record}>
          <SelectField
            id="cs-client"
            label={t('clientSystems.client')}
            value={form.clientId}
            options={[none, ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` }))]}
            onChange={set('clientId')}
          />
          {text('system')}
          {text('role')}
          <SelectField
            id="cs-holder"
            label={t('clientSystems.holderId')}
            value={form.holderId}
            options={[none, ...staff.map((s) => ({ value: s.id, label: s.name }))]}
            onChange={set('holderId')}
          />
          {text('grantedOn', 'date')}
          {text('expiresOn', 'date')}
          {text('note')}
          <Button type="submit">{t('clientSystems.save')}</Button>
        </Form>
      </Card>
    </>
  );
}

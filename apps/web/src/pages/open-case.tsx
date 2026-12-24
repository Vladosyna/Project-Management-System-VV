// Open a case (E6 AC1): client, store (optional), type, priority, accountable owner (staff), internal title, devices
// by SN (one per line), source. The case starts as New and internal; triage facts are added on the case later.
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextArea, TextField, useI18n, LoadFailed } from '@ocs/ui';
import {
  loadPortfolio,
  loadStaff,
  openCase,
  type ClientSummary,
  type SiteSummary,
  type StaffMember,
} from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed';
const TYPES = [
  'bug',
  'data',
  'feature',
  'configuration',
  'hardware',
  'network',
  'infrastructure',
  'question',
  'security',
  'complaint',
];
const SOURCES = ['manual', 'mail', 'dingtalk', 'portal'];
const EMPTY = {
  clientId: '',
  siteId: '',
  type: 'bug',
  priority: 'P1',
  ownerId: '',
  title: '',
  devices: '',
  source: 'manual',
};

/** `start`: what is known already, e.g. from a letter; every field can still be changed. */
export function OpenCase(props: { start?: Partial<typeof EMPTY>; onOpened: (id: string) => void }) {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [form, setForm] = useState({ ...EMPTY, ...props.start });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    Promise.all([loadPortfolio(), loadStaff()]).then(
      ([p, people]) => {
        setClients(p.clients);
        setSites(p.sites);
        setStaff(people);
        setFailed(false);
      },
      () => {
        setFailed(true);
      },
    );
  }, [attempt]);
  const set = (key: keyof typeof EMPTY) => (e: { currentTarget: { value: string } }) => {
    setForm({ ...form, [key]: e.currentTarget.value, ...(key === 'clientId' ? { siteId: '' } : {}) });
  };
  const pick = (key: keyof typeof EMPTY, options: { value: string; label: string }[]) => (
    <SelectField
      id={`oc-${key}`}
      label={t(`cases.open.${key}` as never)}
      value={form[key]}
      options={[{ value: '', label: t('cases.open.choose') }, ...options]}
      onChange={set(key)}
    />
  );
  const save = async () => {
    setOutcome(null);
    try {
      const r = await openCase({
        clientId: form.clientId,
        ...(form.siteId ? { siteId: form.siteId } : {}),
        type: form.type,
        priority: form.priority,
        ownerId: form.ownerId,
        title: form.title.trim(),
        devices: form.devices
          .split('\n')
          .map((d) => d.trim())
          .filter((d) => d !== ''),
        source: { kind: form.source },
      });
      if (typeof r === 'string') {
        setOutcome(r);
        return;
      }
      setOutcome('ok');
      setForm(EMPTY);
      props.onOpened(r.id);
    } catch {
      setOutcome('failed');
    }
  };
  return (
    <Form onSubmit={save}>
      {failed ? (
        <LoadFailed
          onRetry={() => {
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {pick(
        'clientId',
        clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
      )}
      {pick(
        'siteId',
        sites
          .filter((s) => s.clientId === form.clientId)
          .map((s) => ({ value: s.id, label: `${s.projectId} · ${s.name}` })),
      )}
      {pick(
        'type',
        TYPES.map((x) => ({ value: x, label: t(`cases.type.${x}` as never) })),
      )}
      {pick(
        'priority',
        ['P0', 'P1', 'P2'].map((x) => ({ value: x, label: x })),
      )}
      {pick(
        'ownerId',
        staff.map((s) => ({ value: s.id, label: s.name })),
      )}
      <TextField id="oc-title" label={t('cases.open.title')} value={form.title} onChange={set('title')} />
      <TextArea
        id="oc-devices"
        label={t('cases.open.devices')}
        value={form.devices}
        onChange={set('devices')}
      />
      {pick(
        'source',
        SOURCES.map((x) => ({ value: x, label: t(`cases.source.${x}` as never) })),
      )}
      <Button type="submit">{t('cases.open.save')}</Button>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`cases.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </Form>
  );
}

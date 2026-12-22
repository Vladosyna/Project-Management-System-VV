// E1 (SOP-DEL-02 §3–§5): a director or admin adds a client or a store by hand; the store gets its Project ID from OCS and
// opens right away. The same commands an AI agent uses for a person.
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Button, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { createRecord, loadProgrammes, type ClientSummary } from '../api.ts';

type Failed = 'forbidden' | 'invalid' | 'conflict' | 'failed';
const upper = (v: string) => v.trim().toUpperCase();

function NewClient(props: { onCreated: (c: ClientSummary) => void }) {
  const { t } = useI18n();
  const [shortCode, setShortCode] = useState('');
  const [name, setName] = useState('');
  const [failed, setFailed] = useState<Failed | null>(null);
  const save = async () => {
    const r = await createRecord('clients', { shortCode, name }).catch(() => 'failed' as const);
    setFailed(typeof r === 'string' ? r : null);
    if (typeof r === 'string') return;
    props.onCreated({ id: r.id, shortCode: upper(shortCode), name: name.trim() });
    setShortCode('');
    setName('');
  };
  return (
    <details className="ocs-more">
      <summary>{t('newStore.client')}</summary>
      <Form onSubmit={save}>
        <TextField
          id="new-client-name"
          label={t('newStore.clientName')}
          value={name}
          onChange={(e) => {
            setName(e.currentTarget.value);
          }}
        />
        <TextField
          id="new-client-code"
          label={t('newStore.clientCode')}
          hint={t('newStore.clientCodeHint')}
          value={shortCode}
          onChange={(e) => {
            setShortCode(e.currentTarget.value);
          }}
        />
        <Button type="submit" variant="secondary" disabled={!shortCode.trim() || !name.trim()}>
          {t('newStore.saveClient')}
        </Button>
        {failed ? <FormMessage tone="error">{t(`newStore.${failed}`)}</FormMessage> : null}
      </Form>
    </details>
  );
}

const EMPTY = { clientId: '', name: '', countryCode: '', cityName: '', cityCode: '', standard: 'S' };

export function NewStore(props: { clients: readonly ClientSummary[] }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [added, setAdded] = useState<ClientSummary[]>([]);
  const [f, setF] = useState(EMPTY);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [programmes, setProgrammes] = useState<Awaited<ReturnType<typeof loadProgrammes>>>([]);
  /** '' = none, 'new' = the one named below, else the id of an existing one. */
  const [programme, setProgramme] = useState('');
  const [programmeName, setProgrammeName] = useState('');
  useEffect(() => {
    setProgramme('');
    setProgrammes([]);
    if (!f.clientId) return;
    let current = true;
    loadProgrammes(f.clientId).then(
      (p) => {
        if (current) setProgrammes(p);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [f.clientId]);
  const clients = [...props.clients, ...added];
  const code = clients.find((c) => c.id === f.clientId)?.shortCode;
  const field = (key: 'name' | 'countryCode' | 'cityName' | 'cityCode', hint?: string) => (
    <TextField
      id={`new-store-${key}`}
      label={t(`newStore.${key}`)}
      {...(hint ? { hint } : {})}
      value={f[key]}
      onChange={(e) => {
        setF({ ...f, [key]: e.currentTarget.value });
      }}
    />
  );
  const complete =
    Object.values(f).every((v) => v.trim() !== '') && (programme !== 'new' || programmeName.trim() !== '');
  const save = async () => {
    let programmeId = programme;
    if (programme === 'new') {
      const p = await createRecord('programmes', { clientId: f.clientId, name: programmeName }).catch(
        () => 'failed' as const,
      );
      if (typeof p === 'string') {
        setFailed(p);
        return;
      }
      // If the store is refused next, the programme is there already: it is chosen, not created again.
      programmeId = p.id;
      setProgrammes([...programmes, { id: p.id, name: programmeName.trim() }]);
      setProgramme(p.id);
    }
    const r = await createRecord('sites', { ...f, ...(programmeId ? { programmeId } : {}) }).catch(
      () => 'failed' as const,
    );
    if (typeof r === 'string') setFailed(r);
    else await navigate({ to: '/sites/$siteId/$tab', params: { siteId: r.id, tab: 'overview' } });
  };
  return (
    <details className="ocs-more">
      <summary>{t('newStore.title')}</summary>
      <NewClient
        onCreated={(c) => {
          setAdded([...added, c]);
          setF({ ...f, clientId: c.id });
        }}
      />
      <Form onSubmit={save}>
        <SelectField
          id="new-store-client"
          label={t('newStore.ofClient')}
          value={f.clientId}
          options={[
            { value: '', label: '—' },
            ...clients.map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
          ]}
          onChange={(e) => {
            setF({ ...f, clientId: e.currentTarget.value });
          }}
        />
        <SelectField
          id="new-store-programme"
          label={t('newStore.programme')}
          value={programme}
          disabled={!f.clientId}
          options={[
            { value: '', label: t('newStore.programmeNone') },
            ...programmes.map((p) => ({ value: p.id, label: p.name })),
            { value: 'new', label: t('newStore.programmeNew') },
          ]}
          onChange={(e) => {
            setProgramme(e.currentTarget.value);
          }}
        />
        {programme === 'new' ? (
          <TextField
            id="new-store-programme-name"
            label={t('newStore.programmeName')}
            value={programmeName}
            onChange={(e) => {
              setProgrammeName(e.currentTarget.value);
            }}
          />
        ) : null}
        {field('name')}
        {field('countryCode', t('newStore.countryHint'))}
        {field('cityName')}
        {field('cityCode', t('newStore.cityHint'))}
        <SelectField
          id="new-store-standard"
          label={t('newStore.standard')}
          value={f.standard}
          options={(['S', 'L'] as const).map((s) => ({ value: s, label: t(`newStore.standard.${s}`) }))}
          onChange={(e) => {
            setF({ ...f, standard: e.currentTarget.value });
          }}
        />
        {complete && code ? (
          <p>
            {t('newStore.preview', {
              id: `${code}-${upper(f.countryCode)}-${upper(f.cityCode)}-…`,
            })}
          </p>
        ) : null}
        <Button type="submit" disabled={!complete}>
          {t('newStore.save')}
        </Button>
        {failed ? <FormMessage tone="error">{t(`newStore.${failed}`)}</FormMessage> : null}
      </Form>
    </details>
  );
}

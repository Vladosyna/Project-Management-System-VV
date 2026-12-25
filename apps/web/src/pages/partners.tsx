// Admin → Partners (E1 AC4, rule 5): installer companies by their real name, for staff only, and the letter each client
// knows them by. A client never sees a real name; a letter, once given, does not change.
import { useEffect, useState } from 'react';
import { Button, Card, DataTable, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import { FormButton } from '../form-button.tsx';
import { countryName } from '../dates.ts';
import { PartnerCountries } from './partner-countries.tsx';
import { PartnerInvite } from './partner-invite.tsx';
import { installerWrite, loadPartners, loadPortfolio, type ClientSummary, type Partner } from '../api.ts';

type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';

export function PartnersCard() {
  const { t, language } = useI18n();
  const names = new Intl.DisplayNames([language], { type: 'language' });
  const nameOf = (code: string) => names.of(code) ?? code;
  const [partners, setPartners] = useState<readonly Partner[] | 'forbidden' | 'failed' | null>(null);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [version, setVersion] = useState(0);
  const [company, setCompany] = useState({ realName: '', countryCode: '' });
  const [link, setLink] = useState({ partnerId: '', clientId: '' });
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  useEffect(() => {
    void loadPartners().then(
      (p) => {
        setPartners(p ?? 'forbidden');
      },
      () => {
        setPartners('failed');
      },
    );
    void loadPortfolio().then(
      (p) => {
        setClients(p.clients);
      },
      () => {
        setClients([]);
      },
    );
  }, [version]);
  const [speak, setSpeak] = useState({ partnerId: '', languages: '' });
  const save = async (path: string, body: Record<string, string | string[]>) => {
    const r = await installerWrite(path, body).catch(() => 'failed' as const);
    setOutcome(r);
    if (r === 'ok') setVersion((v) => v + 1);
    return r === 'ok';
  };
  const list = Array.isArray(partners) ? (partners as readonly Partner[]) : [];
  const codeOf = (id: string) => clients.find((c) => c.id === id)?.shortCode ?? '—';
  /** A partner gets one letter per client. */
  const has = (partnerId: string, clientId: string) =>
    list.find((p) => p.id === partnerId)?.labels.some((l) => l.clientId === clientId) === true;
  return (
    <Card title={t('partners.title')} titleId="admin-partners">
      <p>{t('partners.intro')}</p>
      {partners === 'forbidden' ? <p>{t('partners.forbidden')}</p> : null}
      {partners === 'failed' ? <FormMessage tone="error">{t('partners.failed')}</FormMessage> : null}
      {list.length > 0 ? (
        <DataTable
          caption={t('partners.title')}
          rows={list}
          rowId={(p) => p.id}
          columns={[
            {
              key: 'name',
              label: t('partners.realName'),
              render: (p) => p.realName,
              sortValue: (p) => p.realName,
              phone: 'title',
            },
            {
              key: 'country',
              label: t('partners.countryCode'),
              render: (p) => countryName(p.countryCode, language),
              sortValue: (p) => countryName(p.countryCode, language),
            },
            {
              key: 'works',
              label: t('partners.worksIn'),
              render: (p) => p.workCountries.map((c) => countryName(c, language)).join(', ') || '—',
            },
            {
              key: 'languages',
              label: t('partners.languages'),
              render: (p) => p.languages?.map(nameOf).join(', ') ?? t('partners.languagesUnknown'),
            },
            {
              key: 'labels',
              label: t('partners.labels'),
              render: (p) => p.labels.map((l) => `${codeOf(l.clientId)}: ${l.label}`).join(', ') || '—',
            },
          ]}
        />
      ) : null}
      <FormButton label={t('partners.assign')}>
        {(close) => (
          <Form
            onSubmit={async () => {
              const ok = await save(`clients/${encodeURIComponent(link.clientId)}/partners`, {
                partnerId: link.partnerId,
              });
              if (!ok) return;
              setLink({ partnerId: '', clientId: '' });
              close();
            }}
          >
            <SelectField
              id="partner-company"
              label={t('partners.company')}
              value={link.partnerId}
              options={[
                { value: '', label: '—' },
                ...list.map((p) => ({
                  value: p.id,
                  label: `${p.realName} (${countryName(p.countryCode, language)})`,
                })),
              ]}
              onChange={(e) => {
                setLink({ partnerId: e.currentTarget.value, clientId: '' });
              }}
            />
            <SelectField
              id="partner-client"
              label={t('partners.client')}
              value={link.clientId}
              options={[
                { value: '', label: '—' },
                ...clients
                  .filter((c) => !has(link.partnerId, c.id))
                  .map((c) => ({ value: c.id, label: `${c.shortCode} — ${c.name}` })),
              ]}
              onChange={(e) => {
                setLink({ ...link, clientId: e.currentTarget.value });
              }}
            />
            <Button type="submit" disabled={!link.partnerId || !link.clientId}>
              {t('partners.saveAssign')}
            </Button>
          </Form>
        )}
      </FormButton>
      <PartnerInvite partners={list} />
      <PartnerCountries partners={list} save={save} />
      <FormButton label={t('partners.speak')}>
        {(close) => (
          <Form
            onSubmit={async () => {
              const languages = speak.languages.split(/[^a-zA-Z]+/).filter(Boolean);
              const ok = await save(`partners/${encodeURIComponent(speak.partnerId)}/languages`, {
                languages,
              });
              if (!ok) return;
              setSpeak({ partnerId: '', languages: '' });
              close();
            }}
          >
            <SelectField
              id="partner-speaks"
              label={t('partners.speakCompany')}
              value={speak.partnerId}
              options={[{ value: '', label: '—' }, ...list.map((p) => ({ value: p.id, label: p.realName }))]}
              onChange={(e) => {
                const id = e.currentTarget.value;
                setSpeak({
                  partnerId: id,
                  languages: list.find((p) => p.id === id)?.languages?.join(', ') ?? '',
                });
              }}
            />
            <TextField
              id="partner-languages"
              label={t('partners.languages')}
              hint={t('partners.languagesHint')}
              value={speak.languages}
              onChange={(e) => {
                setSpeak({ ...speak, languages: e.currentTarget.value });
              }}
            />
            <Button type="submit" variant="secondary" disabled={!speak.partnerId || !speak.languages.trim()}>
              {t('partners.saveLanguages')}
            </Button>
          </Form>
        )}
      </FormButton>
      <FormButton label={t('partners.new')}>
        {(close) => (
          <Form
            onSubmit={async () => {
              if (!(await save('partners', company))) return;
              setCompany({ realName: '', countryCode: '' });
              close();
            }}
          >
            <TextField
              id="partner-name"
              label={t('partners.realName')}
              hint={t('partners.realNameHint')}
              value={company.realName}
              onChange={(e) => {
                setCompany({ ...company, realName: e.currentTarget.value });
              }}
            />
            <TextField
              id="partner-country"
              label={t('partners.countryCode')}
              maxLength={2}
              value={company.countryCode}
              onChange={(e) => {
                setCompany({ ...company, countryCode: e.currentTarget.value });
              }}
            />
            <Button type="submit" variant="secondary" disabled={!company.realName || !company.countryCode}>
              {t('partners.save')}
            </Button>
          </Form>
        )}
      </FormButton>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`partners.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </Card>
  );
}

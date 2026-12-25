// One platform ticket beside the list (E6 AC7, D-65): what the client wrote, where it is linked, and the link form: client,
// country, then a store or the whole country. Links live in OCS; nothing is written to the platform from here.
import { useState } from 'react';
import { Button, Form, FormMessage, SelectField, SidePanel, useI18n } from '@ocs/ui';
import {
  linkTicket,
  unlinkTicket,
  type ClientSummary,
  type PlatformTicket,
  type SiteSummary,
} from '../api.ts';
import { platformWord } from '../record-words.ts';
import { countryName } from '../dates.ts';

export function TicketPanel(props: {
  ticket: PlatformTicket;
  clients: readonly ClientSummary[];
  sites: readonly SiteSummary[];
  canLink: boolean;
  onChanged: () => void;
  onClose: () => void;
}) {
  const { t, language } = useI18n();
  const { ticket, sites } = props;
  const [client, setClient] = useState(ticket.clientId ?? ticket.candidateClientIds[0] ?? '');
  const [country, setCountry] = useState('');
  const [site, setSite] = useState('');
  const [outcome, setOutcome] = useState<'ok' | 'failed' | null>(null);
  const ofClient = sites.filter((s) => s.clientId === (ticket.clientId ?? client));
  const countries = [...new Set(ofClient.map((s) => s.countryCode))].sort();
  const choose = { value: '', label: t('tickets.choose') };
  const run = async (write: Promise<string>) => {
    setOutcome(null);
    const ok = await write.then(
      (r) => r === 'ok',
      () => false,
    );
    setOutcome(ok ? 'ok' : 'failed');
    if (ok) props.onChanged();
  };
  const facts = [
    [t('tickets.account'), ticket.accountName],
    [t('tickets.store'), [ticket.storeName, ticket.storeCode].filter(Boolean).join(', ')],
    [t('tickets.device'), ticket.deviceSn],
    [t('tickets.handler'), ticket.handlerName],
  ].filter(([, value]) => value);
  return (
    <SidePanel
      title={ticket.title}
      meta={[ticket.number, ticket.priority, platformWord(ticket.status)].filter(Boolean).join(' · ')}
      onClose={props.onClose}
    >
      <ul className="ocs-facts ui-table">
        {facts.map(([label, value]) => (
          <li key={label}>
            <span className="ocs-muted">{label}</span>
            <span>{value}</span>
          </li>
        ))}
      </ul>
      {ticket.description ? <p>{ticket.description}</p> : null}
      <h3>{t('tickets.links')}</h3>
      {ticket.links.length === 0 ? <p className="ocs-muted">{t('tickets.links.none')}</p> : null}
      <ul className="ocs-facts">
        {ticket.links.map((l) => {
          const name =
            l.projectId ?? t('tickets.wholeCountry', { country: countryName(l.countryCode, language) });
          return (
            <li key={l.id}>
              <span>
                {name}
                {l.automatic ? <span className="ocs-muted"> {t('tickets.automatic')}</span> : null}
              </span>
              {props.canLink ? (
                <Button
                  size="sm"
                  variant="quiet"
                  aria-label={`${t('tickets.unlink')}: ${name}`}
                  onClick={() => void run(unlinkTicket(l.id))}
                >
                  {t('tickets.unlink')}
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      {props.canLink ? (
        <Form
          onSubmit={() =>
            run(linkTicket(ticket.id, site ? { siteId: site } : { clientId: client, countryCode: country }))
          }
        >
          {ticket.clientId === null ? (
            <SelectField
              id="ticket-client"
              label={t('tickets.client')}
              value={client}
              options={[choose, ...props.clients.map((c) => ({ value: c.id, label: c.name }))]}
              onChange={(e) => {
                setClient(e.currentTarget.value);
                setCountry('');
                setSite('');
              }}
            />
          ) : null}
          <SelectField
            id="ticket-country"
            label={t('tickets.country')}
            value={country}
            options={[choose, ...countries.map((c) => ({ value: c, label: countryName(c, language) }))]}
            onChange={(e) => {
              setCountry(e.currentTarget.value);
              setSite('');
            }}
          />
          <SelectField
            id="ticket-site"
            label={t('tickets.place')}
            value={site}
            options={[
              { value: '', label: t('tickets.allStores') },
              ...ofClient
                .filter((s) => s.countryCode === country)
                .map((s) => ({ value: s.id, label: `${s.projectId} ${s.name}` })),
            ]}
            onChange={(e) => {
              setSite(e.currentTarget.value);
            }}
          />
          <div>
            <Button type="submit" variant="primary" disabled={country === ''}>
              {t('tickets.link')}
            </Button>
          </div>
        </Form>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`tickets.outcome.${outcome}`)}</FormMessage>
      ) : null}
    </SidePanel>
  );
}

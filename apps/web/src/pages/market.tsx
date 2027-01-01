// The market's own page (MI-5, D-37 decisions 1 and 3): opened from the link of one client and country, without an OCS
// account. A person signs in with a one-time code (D-73), sees every store with what is missing, and fills each store's
// form. In English: the market's language (market-input-in-ocs.md §3). Nothing of the staff's screens is loaded here.
import { useCallback, useEffect, useState } from 'react';
import { AuthLayout, Button, Card, DataTable, Form, FormMessage, I18nProvider, LoadFailed } from '@ocs/ui';
import { PageHeader, PublicPage, StatusChip, TextField, useI18n } from '@ocs/ui';
import type { MessageKey } from '@ocs/i18n';
import { takesFiles } from '../market-input.ts';
import {
  askMarketCode,
  byUrgency,
  commentToVionvision,
  enterMarketCode,
  loadMarketStores,
  saveMarketAnswers,
  signOutOfMarket,
  storeProgress,
  submitMarketForm,
  type MarketData,
  type MarketPageForm,
  type MarketStore,
} from '../market-page.ts';
import { useAddress } from '../use-address.ts';
import { dayLabel } from '../dates.ts';
import { useLatest } from '../latest.ts';
import { AddStore } from './market-add-store.tsx';
import { FieldComments } from './field-comments.tsx';
import { MarketFieldFiles } from './field-files.tsx';
import { FillForAll } from './market-fill.tsx';
import { MarketFieldInput } from './market-field.tsx';
import { MarketVisits } from './market-visits.tsx';
import { MarketSections } from './market-sections.tsx';

function SignIn(props: { token: string; onDone: () => void }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<MessageKey | null>(props.token === '' ? 'market.error.noLink' : null);
  const [pending, setPending] = useState(false);
  const run = async (step: () => Promise<MessageKey | null>) => {
    if (pending) return;
    setPending(true);
    setError(null);
    setError(await step().catch(() => 'market.error.failed' as const));
    setPending(false);
  };
  const ask = () =>
    run(async () => {
      const r = await askMarketCode({ token: props.token, name, email });
      setSent(r === 'sent');
      return r === 'sent' ? null : `market.error.${r}`;
    });
  const enter = () =>
    run(async () => {
      const r = await enterMarketCode({ token: props.token, email, code: code.trim() });
      if (r === 'ok') props.onDone();
      return r === 'ok' ? null : `market.error.${r}`;
    });
  return (
    <AuthLayout title={t('market.title')}>
      <p>{t(sent ? 'market.codeSent' : 'market.signInIntro', { email })}</p>
      <Form onSubmit={sent ? enter : ask}>
        {sent ? (
          <TextField
            key="code"
            id="market-code"
            label={t('market.code')}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            value={code}
            onChange={(e) => {
              setCode(e.currentTarget.value);
            }}
          />
        ) : (
          <>
            <TextField
              id="market-name"
              label={t('market.name')}
              autoComplete="name"
              value={name}
              onChange={(e) => {
                setName(e.currentTarget.value);
              }}
            />
            <TextField
              id="market-email"
              label={t('market.email')}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.currentTarget.value);
              }}
            />
          </>
        )}
        {error ? <FormMessage tone="error">{t(error)}</FormMessage> : null}
        <Button type="submit" disabled={pending || props.token === ''}>
          {t(sent ? 'market.enter' : 'market.sendCode')}
        </Button>
        {sent ? (
          <Button
            variant="quiet"
            onClick={() => {
              setSent(false);
              setCode('');
              setError(null);
            }}
          >
            {t('market.again')}
          </Button>
        ) : null}
      </Form>
    </AuthLayout>
  );
}

const TONE: Record<string, 'ok' | 'wait' | 'risk'> = { submitted: 'ok', reviewed: 'ok', returned: 'risk' };

function Overview(props: { stores: readonly MarketStore[]; onOpen: (id: string) => void }) {
  const { t, language } = useI18n();
  return (
    <DataTable
      caption={t('market.all')}
      rows={byUrgency(props.stores)}
      rowId={(s) => s.id}
      onOpen={(s) => {
        props.onOpen(s.id);
      }}
      columns={[
        {
          key: 'store',
          label: t('market.store'),
          phone: 'title',
          sortValue: (s) => s.name,
          render: (s) => (
            <Button
              variant="quiet"
              size="sm"
              onClick={() => {
                props.onOpen(s.id);
              }}
            >
              {s.name}
            </Button>
          ),
        },
        { key: 'city', label: t('market.city'), sortValue: (s) => s.city, render: (s) => s.city },
        {
          key: 'state',
          label: t('market.state'),
          render: (s) =>
            s.forms.length === 0
              ? t('market.noForm')
              : [...new Set(s.forms.map((f) => f.status))].map((status) => (
                  <StatusChip key={status} tone={TONE[status] ?? 'wait'}>
                    {t(`mi.status.${status}` as MessageKey)}
                  </StatusChip>
                )),
        },
        {
          key: 'done',
          label: t('market.done'),
          sortValue: (s) => storeProgress(s).missing.length,
          render: (s) => {
            const p = storeProgress(s);
            return s.forms.length === 0
              ? '—'
              : t('market.doneOf', { answered: String(p.answered), required: String(p.required) });
          },
        },
        {
          key: 'due',
          label: t('market.due'),
          sortValue: (s) => storeProgress(s).due ?? '9999',
          render: (s) => {
            const { due } = storeProgress(s);
            return due ? dayLabel(due, language) : '—';
          },
        },
      ]}
    />
  );
}

/** What the form's state means for the market; nothing while it is being filled in. */
const STATE: Record<string, MessageKey> = {
  submitted: 'market.state.submitted',
  changed_review_needed: 'market.state.changed',
  reviewed: 'market.state.reviewed',
  returned: 'market.state.returned',
};

function StoreForm(props: {
  stores: readonly MarketStore[];
  files: boolean;
  form: MarketPageForm;
  reload: () => void;
  onSignedOut: () => void;
}) {
  const { t, language } = useI18n();
  const { form } = props;
  const [reason, setReason] = useState('');
  const [failed, setFailed] = useState(false);
  const sent = (r: 'ok' | 'signed_out' | 'failed') => {
    if (r === 'signed_out') props.onSignedOut();
    if (r === 'ok') props.reload();
    return r === 'ok';
  };
  const label = (key: string) => form.fields.find((f) => f.key === key)?.labelEn ?? key;
  return (
    <Card title={form.name} titleId={`form-${form.requestId}`}>
      <p>
        <strong>
          {t('market.progress', {
            answered: String(form.progress.answered),
            required: String(form.progress.required),
          })}
        </strong>
        {form.dueOn ? ` · ${t('mi.due', { date: dayLabel(form.dueOn, language) })}` : ''}
      </p>
      {STATE[form.status] ? <p>{t(STATE[form.status] ?? 'market.title')}</p> : null}
      {form.submitted ? (
        <TextField
          id={`reason-${form.requestId}`}
          label={t('market.reason')}
          value={reason}
          onChange={(e) => {
            setReason(e.currentTarget.value);
          }}
        />
      ) : null}
      <MarketSections
        market
        form={form}
        field={({ key }, missing) => {
          const field = form.fields.find((f) => f.key === key);
          return field ? (
            <MarketFieldInput
              key={field.key}
              field={field}
              missing={missing}
              setup={
                <>
                  {takesFiles(field.type) ? (
                    <MarketFieldFiles
                      requestId={form.requestId}
                      field={field}
                      canAdd={props.files}
                      onDone={props.reload}
                      onSignedOut={props.onSignedOut}
                    />
                  ) : (
                    <FillForAll stores={props.stores} form={form} field={field} onDone={props.reload} />
                  )}
                  <FieldComments
                    field={field}
                    action="mi.comment.toVionvision"
                    onAdd={async (body) => sent(await commentToVionvision(form.requestId, field.key, body))}
                  />
                </>
              }
              onSave={async (value) => {
                const r = await saveMarketAnswers(form.requestId, [{ field: field.key, value }], { reason });
                if (r === 'signed_out') props.onSignedOut();
                if (r === 'saved') props.reload();
                return r === 'saved' || r === 'invalid' ? r : 'failed';
              }}
            />
          ) : null;
        }}
      />
      {form.submitted ? null : (
        <div className="ocs-stack">
          {form.toSubmit.length > 0 ? (
            <p>
              {form.toSubmit.length > 5
                ? t('market.toSubmitCount', { count: String(form.toSubmit.length) })
                : t('market.toSubmit', { questions: form.toSubmit.map(label).join('; ') })}
            </p>
          ) : null}
          <div>
            <Button
              disabled={form.toSubmit.length > 0}
              onClick={() => {
                void submitMarketForm(form.requestId)
                  .catch(() => 'failed' as const)
                  .then((r) => {
                    setFailed(!sent(r));
                  });
              }}
            >
              {t(form.status === 'returned' ? 'market.submitAgain' : 'market.submit')}
            </Button>
          </div>
          {failed ? <FormMessage tone="error">{t('market.submitFailed')}</FormMessage> : null}
        </div>
      )}
    </Card>
  );
}

/** For the market's IT (I10, D-87): the same for all its stores, so it stands under the list and under each store's form. */
function Firewall({ lines }: { lines: MarketData['firewall'] }) {
  const { t } = useI18n();
  if (lines.length === 0) return null;
  return (
    <Card title={t('market.firewall')} titleId="market-firewall">
      <p>{t('market.firewall.hint')}</p>
      <DataTable
        caption={t('market.firewall')}
        rows={lines}
        rowId={(l) => `${l.ip} ${l.hosts.join(' ')}`}
        columns={[
          {
            key: 'host',
            label: t('market.firewall.host'),
            phone: 'title',
            render: (l) => l.hosts.join(', '),
          },
          { key: 'ip', label: t('market.firewall.ip'), render: (l) => l.ip },
          { key: 'ports', label: t('market.firewall.ports'), render: (l) => l.ports.join(', ') },
        ]}
      />
    </Card>
  );
}

function Stores(props: MarketData & { reload: () => void; onSignedOut: () => void }) {
  const { t } = useI18n();
  const address = useAddress();
  const store = props.stores.find((s) => s.id === address.get('store'));
  const open = (id: string) => {
    address.open({ store: id });
  };
  return (
    <PublicPage>
      <PageHeader
        eyebrow={t('market.title')}
        title={store ? `${store.name} · ${store.city}` : t('market.all')}
        actions={
          <>
            {store ? (
              <Button
                onClick={() => {
                  open('');
                }}
              >
                {t('market.back')}
              </Button>
            ) : null}
            <Button
              variant="quiet"
              onClick={() => {
                void signOutOfMarket().then(props.onSignedOut, props.reload);
              }}
            >
              {t('market.signOut')}
            </Button>
          </>
        }
      />
      {store ? null : (
        <p>
          {t('market.intro')} {t(props.files ? 'market.intro.files' : 'market.intro.noFiles')}
        </p>
      )}
      {store ? <MarketVisits {...props} siteId={store.id} /> : null}
      {store ? (
        store.forms.map((form) => <StoreForm key={form.requestId} {...props} form={form} />)
      ) : (
        <>
          <Overview stores={props.stores} onOpen={open} />
          <MarketVisits {...props} />
          <AddStore proposed={props.proposed} onDone={props.reload} onSignedOut={props.onSignedOut} />
        </>
      )}
      <Firewall lines={props.firewall} />
      {store?.forms.length === 0 ? <p>{t('market.noForm')}</p> : null}
    </PublicPage>
  );
}

function Market() {
  const { t } = useI18n();
  // The link's token stays in the address fragment, which never reaches a server log.
  const [token] = useState(() => window.location.hash.slice(1));
  const [data, setData] = useState<MarketData | 'signed_out' | 'failed' | null>(null);
  const latest = useLatest();
  const reload = useCallback(() => {
    latest(loadMarketStores()).then(
      (s) => {
        setData(s ?? 'signed_out');
      },
      () => {
        setData('failed');
      },
    );
  }, [latest]);
  useEffect(reload, [reload]);
  if (data === null) return <PublicPage>{t('common.loading')}</PublicPage>;
  if (data === 'failed')
    return (
      <PublicPage>
        <LoadFailed onRetry={reload} />
      </PublicPage>
    );
  if (data === 'signed_out') return <SignIn token={token} onDone={reload} />;
  return (
    <Stores
      {...data}
      reload={reload}
      onSignedOut={() => {
        setData('signed_out');
      }}
    />
  );
}

export function MarketPage() {
  return (
    <I18nProvider language="en" onLanguageChange={() => undefined}>
      <Market />
    </I18nProvider>
  );
}

// Commercial tab of a project (E13, D-34 N2): client quotation (D-68), client PO, DPIA, client invoice and price-list price, each amount in its
// own currency and in EUR with the rate used (Vlad 23 Nov). An AI agent's entry shows as "Proposed" until a person
// confirms it; a person's entry is confirmed at once. Wrong records are archived with a reason. Staff only.
// P3 (D-44, D-45): a PO or invoice says which part of the work it covers and may cover further stores of the same
// client and country (a batch); a store it covers shows it too, with the store it was entered on.
import { useEffect, useState } from 'react';
import { FormButton } from '../form-button.tsx';
import { Button, DataTable, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  addCommercial,
  archiveCommercial,
  confirmCommercial,
  linkStores,
  loadCommercial,
  loadFiles,
  loadPortfolio,
  unlinkStore,
  type CommercialRecord,
  type SiteFile,
  type SiteSummary,
} from '../api.ts';
import { Day } from '../day.tsx';
import { dayLabel } from '../dates.ts';
import { RecordFiles } from './record-files.tsx';
import { SiteCountryRecords } from './site-country-records.tsx';
import { PoCheck, StorePricing } from './site-po-check.tsx';
import { SiteWarranty } from './site-warranty.tsx';

const KINDS = ['client_quote', 'client_po', 'dpia', 'client_invoice', 'price_list'] as const;
type Kind = (typeof KINDS)[number];
type Status = 'received' | 'pending' | 'approved' | 'rejected' | 'issued' | 'paid';
const STATUSES: Record<Kind, readonly Status[]> = {
  client_quote: ['issued'],
  client_po: ['received'],
  dpia: ['pending', 'approved', 'rejected'],
  client_invoice: ['issued', 'paid'],
  price_list: ['received'],
};
const PARTS = ['all', 'hardware', 'installation'] as const;
const BATCH: readonly Kind[] = ['client_quote', 'client_po', 'client_invoice'];
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'failed' | 'reason';

export function SiteCommercial(props: { siteId: string }) {
  const { t, language } = useI18n();
  const [rows, setRows] = useState<CommercialRecord[] | 'forbidden' | null>(null);
  const [files, setFiles] = useState<readonly SiteFile[] | undefined>([]);
  const [version, setVersion] = useState(0);
  const [kind, setKind] = useState<Kind>('client_po');
  const [status, setStatus] = useState<Status>('received');
  const [reference, setReference] = useState('');
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('EUR');
  const [rate, setRate] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [inForm, setInForm] = useState(false);
  const [part, setPart] = useState<(typeof PARTS)[number]>('all');
  const [sites, setSites] = useState<SiteSummary[]>([]);
  const [linkRecord, setLinkRecord] = useState('');
  const [linkSite, setLinkSite] = useState('');
  /** Take-off reason per record and store, typed by the PM (Vlad on #216). */
  const [reasons, setReasons] = useState<Record<string, string>>({});
  /** The reason field shows only once the PM chooses to take a store off (Vlad, 8 Dec). */
  const [removing, setRemoving] = useState<string | null>(null);
  useEffect(() => {
    loadPortfolio().then(
      (p) => {
        setSites(p.sites);
      },
      () => {
        setSites([]);
      },
    );
  }, []);

  useEffect(() => {
    // An answer that comes after a later one is old: it would bring an archived record back.
    let current = true;
    const keep =
      <T,>(set: (v: T) => void) =>
      (v: T) => {
        if (current) set(v);
      };
    const setFound = keep(setRows);
    const setAttached = keep(setFiles);
    loadCommercial(props.siteId).then(
      (r) => {
        setFound(r ?? 'forbidden');
      },
      () => {
        setFound([]);
      },
    );
    loadFiles(props.siteId).then(setAttached, () => {
      setAttached([]);
    });
    return () => {
      current = false;
    };
  }, [props.siteId, version]);

  /** From a form the refusal stays in its panel; a saved record closes the panel. */
  const run = async (write: () => Promise<'ok' | 'forbidden' | 'invalid'>, done?: () => void) => {
    setOutcome(null);
    setInForm(done !== undefined);
    try {
      const r = await write();
      setOutcome(r);
      if (r !== 'ok') return;
      setVersion((v) => v + 1);
      setInForm(false);
      done?.();
    } catch {
      setOutcome('failed');
    }
  };
  const said = outcome ? (
    <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`commercial.outcome.${outcome}`)}</FormMessage>
  ) : null;
  const add = (close: () => void) => {
    const cur = currency.trim().toUpperCase();
    const money =
      kind === 'dpia' || amount.trim() === ''
        ? {}
        : {
            money: {
              amount: amount.trim(),
              currency: cur,
              ...(cur === 'EUR' ? {} : { fxRate: rate.trim(), fxDate: date, fxSource: 'manual' }),
            },
          };
    return run(
      () =>
        addCommercial(props.siteId, {
          kind,
          status,
          recordDate: date,
          ...(BATCH.includes(kind) ? { part } : {}),
          ...(reference.trim() ? { reference: reference.trim() } : {}),
          ...money,
        }),
      () => {
        setReference('');
        setAmount('');
        close();
      },
    );
  };

  if (rows === null) return <p>{t('common.loading')}</p>;
  if (rows === 'forbidden') return <p>{t('commercial.noAccess')}</p>;
  // Stores a batch may cover: the same client and country as this store, not this store.
  const here = sites.find((x) => x.id === props.siteId);
  const batchable = sites.filter(
    (x) => here && x.id !== here.id && x.clientId === here.clientId && x.countryCode === here.countryCode,
  );
  // The pricing and PO blocks show our quotations: they load again when a quotation or its stores change (D-68).
  const quotesKey = rows
    .filter((r) => r.kind === 'client_quote' && r.confirmed)
    .map((r) => [r.id, ...r.linkedSites.map((l) => l.siteId)].join('+'))
    .join();
  const batches = rows.filter((r) => r.linkedFrom === null && BATCH.includes(r.kind));
  return (
    <>
      {here ? <SiteCountryRecords clientId={here.clientId} countryCode={here.countryCode} /> : null}
      <StorePricing key={quotesKey} siteId={props.siteId} />
      {here
        ? rows
            .filter((r) => r.kind === 'client_po' && r.linkedFrom === null && r.money !== null)
            .map((r) => (
              <PoCheck
                key={`${r.id}/${quotesKey}`}
                siteId={props.siteId}
                projectId={here.projectId}
                record={r}
              />
            ))
        : null}
      {rows.length === 0 ? <p>{t('commercial.none')}</p> : null}
      {rows.length > 0 ? (
        <DataTable
          caption={t('commercial.title')}
          rows={rows}
          rowId={(r) => r.id}
          columns={[
            {
              key: 'kind',
              label: t('commercial.col.kind'),
              phone: 'title',
              sortValue: (r) => r.kind,
              render: (r) => (
                <>
                  {t(`commercial.kind.${r.kind}`)}
                  {r.part === 'all' ? '' : ` (${t(`commercial.part.${r.part}`)})`}
                </>
              ),
            },
            {
              key: 'reference',
              label: t('commercial.col.reference'),
              sortValue: (r) => r.reference ?? '',
              render: (r) => r.reference ?? '',
            },
            {
              key: 'status',
              label: t('commercial.col.status'),
              sortValue: (r) => r.status,
              render: (r) => (
                <>
                  {t(`commercial.status.${r.status as Status}`)}
                  {r.confirmed ? '' : ` · ${t('commercial.proposed')}`}
                </>
              ),
            },
            {
              key: 'date',
              label: t('commercial.col.date'),
              sortValue: (r) => r.recordDate,
              render: (r) => <Day on={r.recordDate} />,
            },
            {
              key: 'amount',
              label: t('commercial.col.amount'),
              wrap: true,
              sortValue: (r) => Number(r.money?.eur ?? 0),
              render: (r) => (
                <div>
                  {r.money ? `${r.money.amount} ${r.money.currency}` : ''}
                  {r.money && r.money.currency !== 'EUR' ? (
                    <div className="ocs-muted">
                      {t('commercial.eurLine', {
                        eur: r.money.eur,
                        rate: r.money.fxRate,
                        date: dayLabel(r.money.fxDate, language),
                      })}
                    </div>
                  ) : null}
                  {r.share ? (
                    <div>
                      <strong>
                        {r.share.eur === null
                          ? t('commercial.shareNone')
                          : t('commercial.share', { eur: r.share.eur })}
                      </strong>
                    </div>
                  ) : null}
                </div>
              ),
            },
            {
              key: 'stores',
              label: t('commercial.col.stores'),
              wrap: true,
              render: (r) => (
                <div>
                  {r.linkedFrom
                    ? t('commercial.coveredFrom', {
                        project: `${r.linkedFrom.projectId} · ${r.linkedFrom.name}`,
                      })
                    : r.linkedSites.map((l) => (
                        <div key={l.siteId}>
                          {`${l.projectId} · ${l.name}`}{' '}
                          {removing === `${r.id}/${l.siteId}` ? (
                            <>
                              <TextField
                                id={`unlink-${r.id}-${l.siteId}`}
                                label={t('commercial.unlinkReason', { project: l.projectId })}
                                value={reasons[`${r.id}/${l.siteId}`] ?? ''}
                                onChange={(e) => {
                                  setReasons({ ...reasons, [`${r.id}/${l.siteId}`]: e.currentTarget.value });
                                }}
                              />
                              <Button
                                variant="secondary"
                                aria-label={`${t('commercial.unlink')}: ${l.projectId}`}
                                onClick={() => {
                                  const why = (reasons[`${r.id}/${l.siteId}`] ?? '').trim();
                                  if (why) void run(() => unlinkStore(r.id, l.siteId, why));
                                  else setOutcome('reason');
                                }}
                              >
                                {t('commercial.unlink')}
                              </Button>{' '}
                              <Button
                                variant="secondary"
                                onClick={() => {
                                  setRemoving(null);
                                  setOutcome(null);
                                }}
                              >
                                {t('commercial.cancel')}
                              </Button>{' '}
                            </>
                          ) : (
                            <>
                              <Button
                                variant="secondary"
                                aria-label={`${t('commercial.unlink')}: ${l.projectId}`}
                                onClick={() => {
                                  setRemoving(`${r.id}/${l.siteId}`);
                                }}
                              >
                                {t('commercial.unlink')}
                              </Button>{' '}
                            </>
                          )}
                        </div>
                      ))}
                </div>
              ),
            },
            {
              key: 'do',
              label: t('commercial.col.do'),
              wrap: true,
              render: (r) => (
                <>
                  {files ? (
                    <RecordFiles
                      siteId={r.linkedFrom?.siteId ?? props.siteId}
                      recordId={r.id}
                      label={`${t(`commercial.kind.${r.kind}`)} ${r.reference ?? r.recordDate}`}
                      files={files.filter((f) => f.ownerId === r.id)}
                      onDone={() => {
                        setVersion((v) => v + 1);
                      }}
                    />
                  ) : null}
                  {r.linkedFrom ? null : r.confirmed ? null : (
                    <Button
                      variant="secondary"
                      aria-label={`${t('commercial.confirm')}: ${r.reference ?? r.kind}`}
                      onClick={() => void run(() => confirmCommercial(r.id))}
                    >
                      {t('commercial.confirm')}
                    </Button>
                  )}{' '}
                  {r.linkedFrom ? null : (
                    <Button
                      variant="secondary"
                      aria-label={`${t('commercial.archive')}: ${r.reference ?? r.kind}`}
                      onClick={() => void run(() => archiveCommercial(r.id, t('commercial.archiveReason')))}
                    >
                      {t('commercial.archive')}
                    </Button>
                  )}
                </>
              ),
            },
          ]}
        />
      ) : null}
      <FormButton label={t('commercial.add')}>
        {(close) => (
          <Form onSubmit={() => add(close)}>
            <SelectField
              id="commercial-kind"
              label={t('commercial.col.kind')}
              value={kind}
              options={KINDS.map((k) => ({ value: k, label: t(`commercial.kind.${k}`) }))}
              onChange={(e) => {
                const k = e.currentTarget.value as Kind;
                setKind(k);
                setStatus(STATUSES[k][0] ?? 'received');
              }}
            />
            <SelectField
              id="commercial-status"
              label={t('commercial.col.status')}
              value={status}
              options={STATUSES[kind].map((s) => ({ value: s, label: t(`commercial.status.${s}`) }))}
              onChange={(e) => {
                setStatus(e.currentTarget.value as Status);
              }}
            />
            {BATCH.includes(kind) ? (
              <SelectField
                id="commercial-part"
                label={t('commercial.part')}
                value={part}
                options={PARTS.map((p) => ({ value: p, label: t(`commercial.part.${p}`) }))}
                onChange={(e) => {
                  setPart(e.currentTarget.value as (typeof PARTS)[number]);
                }}
              />
            ) : null}
            {BATCH.includes(kind) ? (
              <TextField
                id="commercial-reference"
                label={t('commercial.col.reference')}
                value={reference}
                onChange={(e) => {
                  setReference(e.currentTarget.value);
                }}
              />
            ) : null}
            <TextField
              id="commercial-date"
              type="date"
              label={t('commercial.col.date')}
              value={date}
              onChange={(e) => {
                setDate(e.currentTarget.value);
              }}
            />
            {kind === 'dpia' ? null : (
              <>
                <TextField
                  id="commercial-amount"
                  label={t('commercial.amount')}
                  hint={t('commercial.amountHint')}
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.currentTarget.value);
                  }}
                />
                <TextField
                  id="commercial-currency"
                  label={t('commercial.currency')}
                  maxLength={3}
                  value={currency}
                  onChange={(e) => {
                    setCurrency(e.currentTarget.value);
                  }}
                />
                {currency.trim().toUpperCase() === 'EUR' ? null : (
                  <TextField
                    id="commercial-rate"
                    label={t('commercial.rate')}
                    hint={t('commercial.rateHint')}
                    value={rate}
                    onChange={(e) => {
                      setRate(e.currentTarget.value);
                    }}
                  />
                )}
              </>
            )}
            <div>
              <Button type="submit">{t('commercial.save')}</Button>
            </div>
            {inForm ? said : null}
          </Form>
        )}
      </FormButton>
      {batches.length > 0 && batchable.length > 0 ? (
        <FormButton label={t('commercial.linkTitle')}>
          {(close) => (
            <Form onSubmit={() => run(() => linkStores(linkRecord, [linkSite]), close)}>
              <SelectField
                id="commercial-link-record"
                label={t('commercial.linkRecord')}
                value={linkRecord}
                options={[
                  { value: '', label: t('commercial.pick') },
                  ...batches.map((r) => ({
                    value: r.id,
                    label: `${t(`commercial.kind.${r.kind}`)} ${r.reference ?? ''}`,
                  })),
                ]}
                onChange={(e) => {
                  setLinkRecord(e.currentTarget.value);
                }}
              />
              <SelectField
                id="commercial-link-store"
                label={t('commercial.linkStore')}
                value={linkSite}
                options={[
                  { value: '', label: t('commercial.pick') },
                  ...batchable.map((x) => ({ value: x.id, label: `${x.projectId} · ${x.name}` })),
                ]}
                onChange={(e) => {
                  setLinkSite(e.currentTarget.value);
                }}
              />
              <div>
                <Button type="submit">{t('commercial.link')}</Button>
              </div>
              {inForm ? said : null}
            </Form>
          )}
        </FormButton>
      ) : null}
      {inForm ? null : said}
      <SiteWarranty siteId={props.siteId} />
    </>
  );
}

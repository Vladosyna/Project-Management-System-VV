// Intake tab (E2, SOP-DEL-01 §5 steps 2–3, §6): Sales fills the Handover Card — project type, the §3 questions and
// every §6 item (provided, or N/A with a reason) — saves the draft, sees what is still missing and submits. Group F
// items are only marked as recorded in the restricted notes; their text never goes on the card (AC7). The rules
// live in core; this screen only shows what the API says.
import { useEffect, useState } from 'react';
import { Button, CheckboxGroup, Form, FormMessage, SelectField, TextField, useI18n } from '@ocs/ui';
import {
  intakeWrite,
  loadHandoverCard,
  loadHandoverNeeded,
  type HandoverCardView,
  type HandoverNeeded,
  type StaffMember,
} from '../api.ts';
import { cardContent, CODES, listContent, listsOf, TYPES, type Code, type Lists } from '../card-content.ts';
import { CardItems } from './card-items.tsx';
import { CardLists } from './card-lists.tsx';
import { ConditionalStart } from './conditional-start.tsx';
import { HandoverSwitch } from './handover-switch.tsx';
import { IntakeDecision } from './intake-decision.tsx';
import { IntakeDispute } from './intake-dispute.tsx';

interface Row {
  state: 'none' | 'provided' | 'na';
  text: string;
}
type ItemInput =
  { code: string; status: 'provided'; value?: string } | { code: string; status: 'na'; naReason: string };
type Outcome = 'ok' | 'forbidden' | 'invalid' | 'rule' | 'conflict' | 'failed';

const rowsOf = (card: HandoverCardView | null): Record<string, Row> =>
  Object.fromEntries(
    CODES.map((code) => {
      const it = card?.items.find((i) => i.code === code);
      return [
        code,
        it
          ? { state: it.status, text: (it.status === 'na' ? it.naReason : it.value) ?? '' }
          : { state: 'none', text: '' },
      ];
    }),
  );

export function SiteIntake(props: {
  siteId: string;
  canSwitch: boolean;
  roles: readonly string[];
  staff: readonly StaffMember[];
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [card, setCard] = useState<HandoverCardView | null | 'forbidden' | 'failed' | 'loading'>('loading');
  const [version, setVersion] = useState(0);
  const [market, setMarket] = useState<HandoverNeeded>();
  const [name, setName] = useState('');
  const [type, setType] = useState('');
  const [owner, setOwner] = useState('');
  const [legal, setLegal] = useState('');
  const [addresses, setAddresses] = useState('');
  const [lists, setLists] = useState<Lists>(listsOf(undefined));
  const [flags, setFlags] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, Row>>(rowsOf(null));
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** The card is read first; its form opens on request (D-69). */
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    Promise.all([loadHandoverCard(props.siteId), loadHandoverNeeded(props.siteId)]).then(
      ([c, m]) => {
        setMarket(m);
        setCard(c === undefined ? 'forbidden' : c);
        if (c) {
          setName(c.content.identification?.projectName ?? '');
          setType(c.content.identification?.projectType ?? '');
          setOwner(c.content.identification?.salesOwnerId ?? '');
          setLegal(c.content.identification?.clientLegalEntity ?? '');
          setAddresses(c.content.identification?.siteAddresses ?? '');
          setLists(listsOf(c.content));
          setRows(rowsOf(c));
        }
      },
      () => {
        setCard('failed');
      },
    );
  }, [props.siteId, version]);

  if (card === 'loading') return <p>{t('common.loading')}</p>;
  if (card === 'forbidden') return <p>{t('intake.noAccess')}</p>;
  if (card === 'failed') return <FormMessage tone="error">{t('intake.failed')}</FormMessage>;
  const marketSwitch = market ? (
    <HandoverSwitch
      key={String(market.off === null)}
      market={market}
      canSwitch={props.canSwitch}
      onDone={() => {
        setVersion((v) => v + 1);
      }}
    />
  ) : null;
  // D-71: the whole handover is off for this market; a card written before stays in the Intake Register.
  if (market?.off) return marketSwitch;
  const editable = card === null || card.status === 'draft' || card.status === 'returned';
  const run = async (path: 'handover-card' | 'handover-card/submit', body: Record<string, unknown>) => {
    setOutcome(null);
    try {
      const r = await intakeWrite(props.siteId, path, body);
      setOutcome(r);
      if (r === 'ok') {
        setVersion((v) => v + 1);
        props.onSaved();
      }
    } catch {
      setOutcome('failed');
    }
  };
  const save = () =>
    run('handover-card', {
      content: {
        ...cardContent(card?.content, {
          projectName: name,
          projectType: type,
          clientLegalEntity: legal,
          siteAddresses: addresses,
          salesOwnerId: owner,
        }),
        ...listContent(lists),
      },
      items: CODES.flatMap((code: Code): ItemInput[] => {
        const r = rows[code];
        if (!r || r.state === 'none') return [];
        if (r.state === 'na') return [{ code, status: 'na', naReason: r.text }];
        return [
          {
            code,
            status: 'provided',
            ...(code.startsWith('F') || !r.text.trim() ? {} : { value: r.text.trim() }),
          },
        ];
      }),
      installsOrConfigures: flags.includes('installs'),
      newClientOrPlace: flags.includes('newPlace'),
    });

  return (
    <div className="ocs-stack">
      {marketSwitch}
      {card ? (
        <p>
          {t('intake.status')}: {t(`intake.status.${card.status}`)} · {t('intake.version')} {card.version} ·{' '}
          {t('intake.package')}: {card.package === 'full' ? 'Full' : 'Light'}
        </p>
      ) : (
        <p>{t('intake.none')}</p>
      )}
      {card && editable ? (
        <p>
          {card.gaps.length > 0
            ? t('intake.gaps', { codes: card.gaps.map((g) => g.code).join(', ') })
            : t('intake.ready')}
        </p>
      ) : null}
      {editable ? (
        <div className="ocs-row">
          <Button
            variant={card?.gaps.length === 0 ? 'secondary' : 'primary'}
            aria-expanded={writing}
            onClick={() => {
              setWriting(!writing);
            }}
          >
            {t(writing ? 'intake.read' : 'intake.write')}
          </Button>
          {card?.status === 'draft' ? (
            <Button
              variant={card.gaps.length === 0 ? 'primary' : 'secondary'}
              onClick={() => void run('handover-card/submit', {})}
            >
              {t('intake.submit')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>{t(`intake.outcome.${outcome}`)}</FormMessage>
      ) : null}
      {editable && writing ? (
        <Form onSubmit={save}>
          <TextField
            id="intake-name"
            label={t('intake.projectName')}
            value={name}
            onChange={(e) => {
              setName(e.currentTarget.value);
            }}
          />
          <SelectField
            id="intake-type"
            label={t('intake.projectType')}
            value={type}
            options={[
              { value: '', label: '—' },
              ...TYPES.map((x) => ({ value: x, label: t(`intake.type.${x}`) })),
            ]}
            onChange={(e) => {
              setType(e.currentTarget.value);
            }}
          />
          <SelectField
            id="intake-owner"
            label={t('intake.salesOwner')}
            value={owner}
            options={[{ value: '', label: '—' }, ...props.staff.map((s) => ({ value: s.id, label: s.name }))]}
            onChange={(e) => {
              setOwner(e.currentTarget.value);
            }}
          />
          <TextField
            id="intake-legal"
            label={t('cardLists.legalEntity')}
            value={legal}
            onChange={(e) => {
              setLegal(e.currentTarget.value);
            }}
          />
          <TextField
            id="intake-addresses"
            label={t('cardLists.addresses')}
            value={addresses}
            onChange={(e) => {
              setAddresses(e.currentTarget.value);
            }}
          />
          <CheckboxGroup
            legend={t('intake.package')}
            options={[
              { id: 'installs', label: t('intake.installs') },
              { id: 'newPlace', label: t('intake.newPlace') },
            ]}
            value={flags}
            onChange={setFlags}
          />
          <table className="ocs-table">
            <thead>
              <tr>
                <th scope="col">{t('intake.col.item')}</th>
                <th scope="col">{t('intake.col.state')}</th>
                <th scope="col">{t('intake.col.detail')}</th>
              </tr>
            </thead>
            <tbody>
              {CODES.map((code) => {
                const r = rows[code] ?? { state: 'none', text: '' };
                const set = (patch: Partial<Row>) => {
                  setRows((rs) => ({ ...rs, [code]: { ...r, ...patch } }));
                };
                const label = `${code} ${t(`intake.item.${code}`)}`;
                const restricted = code.startsWith('F') && r.state === 'provided';
                return (
                  <tr key={code}>
                    <th scope="row">{label}</th>
                    <td>
                      <SelectField
                        id={`intake-${code}-state`}
                        label={`${t('intake.col.state')} ${code}`}
                        value={r.state}
                        options={(['none', 'provided', 'na'] as const).map((s) => ({
                          value: s,
                          label: t(`intake.state.${s}`),
                        }))}
                        onChange={(e) => {
                          set({ state: e.currentTarget.value as Row['state'] });
                        }}
                      />
                    </td>
                    <td>
                      {restricted ? (
                        t('intake.restricted')
                      ) : r.state === 'none' ? null : (
                        <TextField
                          id={`intake-${code}-text`}
                          label={`${t('intake.col.detail')} ${code}`}
                          value={r.text}
                          onChange={(e) => {
                            set({ text: e.currentTarget.value });
                          }}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <CardLists lists={lists} onChange={setLists} />
          <div>
            <Button type="submit">{t('intake.save')}</Button>
          </div>
        </Form>
      ) : null}
      {card && !(editable && writing) ? <CardItems card={card} /> : null}
      {card && (card.conditionalStart || props.roles.includes('sponsor')) ? (
        <ConditionalStart
          siteId={props.siteId}
          card={card}
          codes={CODES}
          onDone={() => {
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
      {card ? (
        <IntakeDispute
          siteId={props.siteId}
          card={card}
          onDone={() => {
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
      {card && (card.decision || props.roles.includes('director')) ? (
        <IntakeDecision
          siteId={props.siteId}
          card={card}
          codes={CODES}
          onDone={() => {
            setVersion((v) => v + 1);
          }}
        />
      ) : null}
    </div>
  );
}

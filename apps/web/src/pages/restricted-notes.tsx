// Intake tab (E2 AC7, D-28): the project's restricted notes, group F. Only its Sales owner, its PM, a director and the
// sponsor get this card; for everybody else the server refuses and nothing is shown.
import { useEffect, useState } from 'react';
import { Button, Card, Form, FormMessage, SelectField, TextArea, useI18n } from '@ocs/ui';
import { installerWrite, loadRestrictedNotes, type RestrictedNote } from '../api.ts';
import { dayLabel } from '../dates.ts';

const ITEMS = ['F1', 'F2', 'F3', 'F4', 'F5'] as const;

export function RestrictedNotes(props: { siteId: string }) {
  const { t, language } = useI18n();
  const [notes, setNotes] = useState<readonly RestrictedNote[] | null>(null);
  const [version, setVersion] = useState(0);
  const [item, setItem] = useState<string>('F1');
  const [body, setBody] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadRestrictedNotes(props.siteId).then(
      (n) => {
        setNotes(n ?? null);
      },
      () => {
        setNotes(null);
      },
    );
  }, [props.siteId, version]);
  if (notes === null) return null;
  const run = async (path: string, input: Record<string, string>) => {
    const ok = (await installerWrite(path, input).catch(() => 'failed')) === 'ok';
    setFailed(!ok);
    if (ok) setVersion((v) => v + 1);
    return ok;
  };
  return (
    <Card title={t('restrictedNotes.title')} titleId="restricted-notes">
      <p>{t('restrictedNotes.intro')}</p>
      {notes.length === 0 ? <p className="ocs-muted">{t('restrictedNotes.none')}</p> : null}
      <ul>
        {notes.map((n) => (
          <li key={n.id}>
            <div className="ocs-muted">
              {n.itemCode ? `${t(`intake.item.${n.itemCode}`)} · ` : ''}
              {n.author ?? '—'} · {dayLabel(n.createdAt.slice(0, 10), language)}
            </div>
            <div>{n.body}</div>
            <Button
              size="sm"
              variant="quiet"
              onClick={() => void run(`restricted-notes/${encodeURIComponent(n.id)}/archive`, {})}
            >
              {t('restrictedNotes.archive')}
            </Button>
          </li>
        ))}
      </ul>
      <Form
        onSubmit={async () => {
          const path = `sites/${encodeURIComponent(props.siteId)}/restricted-notes`;
          if (await run(path, { itemCode: item, body })) setBody('');
        }}
      >
        <SelectField
          id="restricted-item"
          label={t('restrictedNotes.item')}
          value={item}
          options={ITEMS.map((c) => ({ value: c, label: `${c} ${t(`intake.item.${c}`)}` }))}
          onChange={(e) => {
            setItem(e.currentTarget.value);
          }}
        />
        <TextArea
          id="restricted-body"
          label={t('restrictedNotes.body')}
          value={body}
          onChange={(e) => {
            setBody(e.currentTarget.value);
          }}
        />
        <Button type="submit" disabled={body.trim() === ''}>
          {t('restrictedNotes.save')}
        </Button>
      </Form>
      {failed ? <FormMessage tone="error">{t('restrictedNotes.failed')}</FormMessage> : null}
    </Card>
  );
}

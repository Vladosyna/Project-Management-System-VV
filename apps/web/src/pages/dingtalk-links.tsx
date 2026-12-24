// Admin → DingTalk work notices (E9 AC1): link each staff member to their DingTalk user id so work notices (new
// action, alert, ETA due) reach them. Staff only — clients and partners are never linked (CLAUDE.md §3 rule 4). The
// API refuses everyone but admins and directors; then the card is not shown. Every string is an i18n key.
import { useEffect, useState } from 'react';
import { Button, Card, DataTable, FormMessage, TextField, useI18n } from '@ocs/ui';
import { Day } from '../day.tsx';

interface Link {
  readonly userId: string;
  readonly name: string;
  readonly dingtalkUserId: string | null;
  readonly linkedOn: string | null;
}
type Outcome = 'ok' | 'conflict' | 'invalid' | 'failed';

async function post(body: unknown): Promise<Outcome> {
  const res = await fetch('/api/dingtalk-links', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return 'ok';
  if (res.status === 409) return 'conflict';
  if (res.status === 400 || res.status === 404 || res.status === 422) return 'invalid';
  return 'failed';
}

export function DingtalkLinks() {
  const { t } = useI18n();
  const [links, setLinks] = useState<Link[] | 'hidden' | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    fetch('/api/dingtalk-links', { credentials: 'same-origin' }).then(
      async (res) => {
        setLinks(res.ok ? ((await res.json()) as Link[]) : 'hidden');
      },
      () => {
        setLinks('hidden');
      },
    );
  }, [version]);
  if (links === null || links === 'hidden') return null;

  const save = async (body: unknown) => {
    const result = await post(body);
    setOutcome(result);
    if (result === 'ok') setVersion((v) => v + 1);
  };

  return (
    <Card title={t('admin.dingtalk.title')} titleId="admin-dingtalk">
      <p>{t('admin.dingtalk.intro')}</p>
      {outcome ? (
        <FormMessage tone={outcome === 'ok' ? 'ok' : 'error'}>
          {t(`admin.dingtalk.outcome.${outcome}`)}
        </FormMessage>
      ) : null}
      <DataTable
        caption={t('admin.dingtalk.title')}
        rows={links}
        rowId={(l) => l.userId}
        columns={[
          {
            key: 'person',
            label: t('admin.dingtalk.col.person'),
            phone: 'title',
            sortValue: (l) => l.name,
            render: (l) => l.name,
          },
          {
            key: 'id',
            label: t('admin.dingtalk.col.id'),
            render: (l) => (
              <TextField
                id={`dingtalk-${l.userId}`}
                label={t('admin.dingtalk.idFor', { name: l.name })}
                value={drafts[l.userId] ?? l.dingtalkUserId ?? ''}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  setDrafts((d) => ({ ...d, [l.userId]: value }));
                }}
              />
            ),
          },
          {
            key: 'since',
            label: t('admin.dingtalk.col.since'),
            sortValue: (l) => l.linkedOn ?? '',
            render: (l) => <Day on={l.linkedOn} />,
          },
          {
            key: 'do',
            label: t('admin.dingtalk.col.action'),
            render: (l) => (
              <>
                <Button
                  type="button"
                  onClick={() =>
                    void save({
                      action: 'link',
                      userId: l.userId,
                      dingtalkUserId: (drafts[l.userId] ?? l.dingtalkUserId ?? '').trim(),
                    })
                  }
                >
                  {t('admin.dingtalk.save')}
                </Button>
                {l.dingtalkUserId ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void save({ action: 'unlink', userId: l.userId })}
                  >
                    {t('admin.dingtalk.unlink')}
                  </Button>
                ) : null}
              </>
            ),
          },
        ]}
      />
    </Card>
  );
}

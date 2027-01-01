// PC (D-81, D-83): the installer scans the cameras of one job one after another: a code goes to the point that is open, then the
// next point without a camera opens. Nothing is installed in OCS until the PM confirms.
import { useEffect, useRef, useState } from 'react';
import { Button, Card, DataTable, Form, FormMessage, StatusChip, TextField, useI18n } from '@ocs/ui';
import { loadPartnerPoints, sendReading, type PartnerJob, type PartnerPoint } from '../api.ts';
import { QrScanner } from './qr-scanner.tsx';

const TONE = { waiting: 'wait', confirmed: 'ok', refused: 'risk' } as const;
const toRead = (p: PartnerPoint) => !p.reading || p.reading.state === 'refused';
const placeOf = (p: PartnerPoint) => [p.zone, p.location].filter(Boolean).join(' · ');

export function CabinetPoints({ job }: { job: PartnerJob }) {
  const { t } = useI18n();
  const [points, setPoints] = useState<readonly PartnerPoint[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  // The scanner calls back between two renders: it must see the points as they are after the code before.
  const now = useRef<{ points: readonly PartnerPoint[]; openId: string | null }>({
    points: [],
    openId: null,
  });
  const show = (next: readonly PartnerPoint[], open: string | null) => {
    now.current = { points: next, openId: open };
    setPoints(next);
    setOpenId(open);
  };
  useEffect(() => {
    let active = true;
    loadPartnerPoints(job.id).then(
      (r) => {
        if (active) show(r?.points ?? [], r?.points.find(toRead)?.id ?? null);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [job.id, version]);

  const take = (raw: string): boolean => {
    const code = raw.trim();
    const { points: list, openId: id } = now.current;
    if (!code || !id || list.some((p) => p.reading?.code === code && !toRead(p))) return false;
    const reading = { code, state: 'waiting' as const, reason: null };
    const next = list.map((p) => (p.id === id ? { ...p, reading } : p));
    show(next, next.find(toRead)?.id ?? null);
    setFailed(false);
    const lost = () => {
      setFailed(true);
      setVersion((v) => v + 1);
    };
    sendReading(job.id, id, code).then((outcome) => {
      if (outcome !== 'ok') lost();
    }, lost);
    return true;
  };

  const open = points?.find((p) => p.id === openId);
  return (
    <Card title={t('cabinet.cameras', { store: job.store })} titleId="cabinet-cameras">
      <p>{t('cabinet.camerasIntro')}</p>
      {points && points.length > 0 ? (
        <p>
          <strong>
            {t('cabinet.readOf', {
              done: String(points.filter((p) => !toRead(p)).length),
              all: String(points.length),
            })}
          </strong>
        </p>
      ) : null}
      {failed ? <FormMessage tone="error">{t('cabinet.readingFailed')}</FormMessage> : null}
      {points === null && !failed ? <p>{t('common.loading')}</p> : null}
      {points?.length === 0 ? <p>{t('cabinet.noPoints')}</p> : null}
      {open ? (
        <Form
          onSubmit={() => {
            if (take(typed)) setTyped('');
          }}
        >
          <h3>{t('cabinet.now', { number: String(open.pointNo), place: placeOf(open) || open.model })}</h3>
          <QrScanner count={points?.filter((p) => !toRead(p)).length ?? 0} onCode={take} />
          <TextField
            id="cabinet-code"
            label={t('workbench.code')}
            maxLength={500}
            value={typed}
            onChange={(e) => {
              setTyped(e.currentTarget.value);
            }}
          />
          <Button type="submit" variant="secondary" disabled={!typed.trim()}>
            {t('workbench.save')}
          </Button>
        </Form>
      ) : null}
      {points && points.length > 0 && !open ? (
        <FormMessage tone="ok">{t('cabinet.allRead')}</FormMessage>
      ) : null}
      {points && points.length > 0 ? (
        <DataTable
          caption={t('cabinet.cameras', { store: job.store })}
          rows={points}
          rowId={(p) => p.id}
          columns={[
            {
              key: 'point',
              label: t('workbench.number'),
              phone: 'title',
              render: (p) => (
                <Button
                  variant="quiet"
                  size="sm"
                  aria-pressed={p.id === openId}
                  onClick={() => {
                    show(points, p.id);
                  }}
                >
                  {t('cabinet.point', { number: String(p.pointNo) })}
                </Button>
              ),
            },
            { key: 'place', label: t('workbench.location'), render: (p) => placeOf(p) || '—' },
            { key: 'model', label: t('workbench.model'), render: (p) => p.model },
            { key: 'code', label: t('workbench.code'), render: (p) => p.reading?.code ?? '—' },
            {
              key: 'state',
              label: t('cabinet.status'),
              render: (p) =>
                p.reading ? (
                  <>
                    <StatusChip tone={TONE[p.reading.state]}>
                      {t(`cabinet.reading.${p.reading.state}`)}
                    </StatusChip>
                    {p.reading.reason ? <div className="ocs-board__meta">{p.reading.reason}</div> : null}
                  </>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      ) : null}
    </Card>
  );
}

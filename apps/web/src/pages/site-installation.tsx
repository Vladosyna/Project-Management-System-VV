import {
  installationModels,
  installationNetworkModes,
  type InstallationPoint,
  type InstallationPointInput,
} from '@ocs/contracts';
import { useEffect, useRef, useState } from 'react';
import { Button, Card, Form, FormMessage, SelectField, TextArea, TextField, useI18n } from '@ocs/ui';
import { loadInstallationPoints, saveInstallationPoint, type SiteSummary } from '../api.ts';
import { InstallationSchedule } from './installation-schedule.tsx';
import { SiteFiles } from './site-files.tsx';
import { SiteForms } from './site-forms.tsx';
import { SiteLifecycle } from './site-lifecycle.tsx';

export function SiteInstallation({ site }: { site: SiteSummary }) {
  const { t } = useI18n();
  return (
    <>
      <Card title={t('site.tab.forms')} titleId="installation-market-input">
        <SiteForms siteId={site.id} />
      </Card>
      <InstallationPoints siteId={site.id} />
      <InstallationSchedule site={site} />
      <Card title={t('workbench.acceptance')} titleId="installation-acceptance">
        <SiteFiles siteId={site.id} fixedFolder="08" />
        <SiteLifecycle siteId={site.id} />
      </Card>
    </>
  );
}

const planFields = ['pointCode', 'location', 'plannedIp', 'plannedPort'] as const;
const actualFields = ['actualSn', 'actualIp', 'actualPort'] as const;
type PointField = (typeof planFields)[number] | (typeof actualFields)[number];

function InstallationPoints({ siteId }: { siteId: string }) {
  const { t } = useI18n();
  const [points, setPoints] = useState<InstallationPoint[] | 'forbidden' | 'failed' | null>(null);
  const [draft, setDraft] = useState<InstallationPointInput | null>(null);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof saveInstallationPoint>>['status'] | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const editing = draft !== null;
  useEffect(() => {
    let active = true;
    void loadInstallationPoints(siteId).then(
      (rows) => {
        if (active) setPoints(rows ?? 'forbidden');
      },
      () => {
        if (active) setPoints('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [siteId, version]);
  useEffect(() => {
    if (editing) heading.current?.focus();
  }, [editing]);

  const open = (point?: InstallationPoint) => {
    setStatus(null);
    setDraft(
      point ?? {
        siteId,
        id: null,
        revision: null,
        pointCode: '',
        location: null,
        model: 'G6',
        networkMode: null,
        plannedIp: null,
        plannedPort: null,
        notes: null,
        actualSn: null,
        actualIp: null,
        actualPort: null,
      },
    );
  };
  const change = <K extends keyof InstallationPointInput>(key: K, value: InstallationPointInput[K]) => {
    setDraft((current) => current && { ...current, [key]: value });
  };
  const submit = async () => {
    if (!draft || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const result = await saveInstallationPoint(draft);
      setStatus(result.status);
      if (result.status === 'ok') {
        setPoints((current) =>
          Array.isArray(current)
            ? [...current.filter(({ id }) => id !== result.point.id), result.point].sort((a, b) =>
                a.pointCode.localeCompare(b.pointCode),
              )
            : current,
        );
        setDraft(null);
      }
      if (result.status === 'conflict') setVersion((current) => current + 1);
    } catch {
      setStatus('failed');
    } finally {
      setBusy(false);
    }
  };
  const field = (key: PointField) => (
    <TextField
      key={key}
      id={`point-${key}`}
      label={t(`workbench.field.${key}`)}
      required={key === 'pointCode'}
      value={draft?.[key] ?? ''}
      onChange={(event) => {
        change(key, key === 'pointCode' ? event.currentTarget.value : event.currentTarget.value || null);
      }}
    />
  );
  const missingPlan = (point: InstallationPoint) =>
    !point.location ||
    !point.networkMode ||
    ((point.networkMode === 'static' || point.networkMode === 'reservation') && !point.plannedIp);
  return (
    <Card title={t('workbench.points')} titleId="installation-points">
      {points === null ? <p>{t('common.loading')}</p> : null}
      {points === 'failed' || points === 'forbidden' ? (
        <FormMessage tone="error">{t(`workbench.${points}`)}</FormMessage>
      ) : null}
      {Array.isArray(points) ? (
        <>
          <p>
            {installationModels
              .map((model) => `${model} × ${String(points.filter((point) => point.model === model).length)}`)
              .join(' · ')}
          </p>
          <p>
            {t('workbench.gaps', {
              plan: String(points.filter(missingPlan).length),
              actual: String(points.filter((point) => !point.actualSn || !point.actualIp).length),
            })}
          </p>
          <Button
            type="button"
            disabled={busy}
            onClick={() => {
              open();
            }}
          >
            {t('workbench.add')}
          </Button>
          {status ? (
            <FormMessage tone={status === 'ok' ? 'ok' : 'error'}>{t(`workbench.${status}`)}</FormMessage>
          ) : null}
          {draft ? (
            <Form onSubmit={submit}>
              <h3 ref={heading} tabIndex={-1}>
                {t(draft.id ? 'workbench.edit' : 'workbench.add')}
              </h3>
              <div className="ocs-schedule-fields">
                {planFields.map(field)}
                <SelectField
                  id="point-model"
                  label={t('workbench.model')}
                  value={draft.model}
                  options={installationModels.map((value) => ({ value, label: value }))}
                  onChange={(event) => {
                    const model = installationModels.find((value) => value === event.currentTarget.value);
                    if (model) change('model', model);
                  }}
                />
                <SelectField
                  id="point-mode"
                  label={t('workbench.network')}
                  value={draft.networkMode ?? ''}
                  options={[
                    { value: '', label: '—' },
                    ...installationNetworkModes.map((value) => ({
                      value,
                      label: t(`workbench.mode.${value}`),
                    })),
                  ]}
                  onChange={(event) => {
                    change(
                      'networkMode',
                      installationNetworkModes.find((value) => value === event.currentTarget.value) ?? null,
                    );
                  }}
                />
              </div>
              <TextArea
                id="point-notes"
                label={t('workbench.notes')}
                value={draft.notes ?? ''}
                onChange={(event) => {
                  change('notes', event.currentTarget.value || null);
                }}
              />
              <h3>{t('workbench.actual')}</h3>
              <div className="ocs-schedule-fields">{actualFields.map(field)}</div>
              <div className="ocs-schedule-fields">
                <Button type="submit" disabled={busy}>
                  {t('workbench.save')}
                </Button>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setDraft(null);
                    setStatus(null);
                  }}
                >
                  {t('schedule.cancel')}
                </Button>
              </div>
            </Form>
          ) : null}
          {points.length ? (
            <ul>
              {points.map((point) => (
                <li key={point.id}>
                  <strong>{point.pointCode}</strong> · {point.model} · {point.location ?? '—'}
                  {missingPlan(point) ? ` · ${t('workbench.planMissing')}` : ''}
                  {!point.actualSn || !point.actualIp ? ` · ${t('workbench.actualMissing')}` : ''}{' '}
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      open(point);
                    }}
                  >
                    {t('workbench.edit')}
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p>{t('workbench.empty')}</p>
          )}
        </>
      ) : null}
    </Card>
  );
}

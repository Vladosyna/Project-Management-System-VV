// The first card of an installed store (visual audit of 25 Dec, step 3): what is left until it is paid.
import { Link } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { Card, StepList, useI18n } from '@ocs/ui';
import { afterInstallation, type AfterStep } from '../after-installation.ts';
import {
  loadCalibration,
  loadCommercial,
  type CommercialRecord,
  type SiteCalibration,
  type SiteLifecycle,
} from '../api.ts';
import { dayLabel } from '../dates.ts';

/** Where each step is recorded. */
const TAB = {
  installed: 'lifecycle',
  calibrated: 'technical',
  accepted: 'lifecycle',
  invoiced: 'commercial',
  paid: 'commercial',
} as const;

export function SiteAfter(props: { siteId: string; life: SiteLifecycle }) {
  const { t, language } = useI18n();
  const [parts, setParts] = useState<{
    calibration: SiteCalibration | undefined;
    records: CommercialRecord[] | undefined;
  } | null>(null);
  useEffect(() => {
    let stale = false;
    void Promise.all([
      loadCalibration(props.siteId).catch(() => undefined),
      loadCommercial(props.siteId).catch(() => undefined),
    ]).then(([calibration, records]) => {
      if (!stale) setParts({ calibration: calibration === 'forbidden' ? undefined : calibration, records });
    });
    return () => {
      stale = true;
    };
  }, [props.siteId]);
  if (!parts) return null;
  const steps = afterInstallation(props.life, parts.calibration, parts.records);
  const left = steps.filter((s) => s.state !== 'done').length;
  const when = (s: AfterStep) =>
    s.doneOn
      ? dayLabel(s.doneOn, language)
      : t(s.waits ? `after.waits.${s.waits}` : s.state === 'now' ? 'after.now' : 'after.later');
  return (
    <Card
      title={t('after.title')}
      titleId="store-after"
      aside={
        left === 0 ? t('after.none') : t('after.left', { left: String(left), all: String(steps.length) })
      }
    >
      <StepList
        label={t('after.title')}
        steps={steps.map((s) => ({
          key: s.key,
          label: t(`after.${s.key}`),
          state: s.state,
          when: when(s),
          note: s.note,
          action:
            s.state === 'now' ? (
              <Link
                className="ocs-button ocs-button--primary ocs-button--sm"
                to="/sites/$siteId/$tab"
                params={{ siteId: props.siteId, tab: TAB[s.key] }}
                search={s.key === 'accepted' ? { form: 'step' } : {}}
              >
                {t(`after.do.${s.key}`)}
              </Link>
            ) : undefined,
        }))}
      />
      <p>
        <Link to="/handover-document/$siteId" params={{ siteId: props.siteId }}>
          {t('handoverDoc.link')}
        </Link>
      </p>
    </Card>
  );
}

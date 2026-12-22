// What a store's header and overview are built from (D-69): lifecycle, devices, open actions, open cases, the plan. A part
// the role may not see stays undefined and its line is left out.
import { useEffect, useState } from 'react';
import {
  loadCases,
  loadLifecycle,
  loadProposal,
  loadSiteActions,
  loadSiteDevices,
  type CaseRow,
  type OpenAction,
  type SiteDevice,
  type SiteLifecycle,
} from './api.ts';
import { openCasesOf } from './pages/site-open-cases.tsx';

export interface StoreFacts {
  readonly life?: SiteLifecycle | undefined;
  readonly devices?: readonly SiteDevice[] | undefined;
  /** Open actions, the earliest due first. */
  readonly actions?: readonly OpenAction[] | undefined;
  readonly cases?: readonly CaseRow[] | undefined;
  /** Sensors in the plan; null = no plan yet. */
  readonly planned?: number | null | undefined;
}

export function useStoreFacts(siteId: string, version: string): StoreFacts {
  const [state, setState] = useState<{ siteId: string; facts: StoreFacts }>({ siteId, facts: {} });
  useEffect(() => {
    let stale = false;
    const part = <T>(p: Promise<T>) => p.catch(() => undefined);
    void Promise.all([
      part(loadLifecycle(siteId)),
      part(loadSiteDevices(siteId)),
      part(loadSiteActions(siteId)),
      part(loadCases()),
      part(loadProposal(siteId)),
    ]).then(([life, devices, actions, cases, plan]) => {
      if (stale) return;
      const facts = {
        life,
        devices,
        actions: actions && [...actions].sort((a, b) => a.due.localeCompare(b.due)),
        cases: cases && openCasesOf(cases, siteId),
        planned: plan ? (plan.active?.sensors ?? null) : undefined,
      };
      setState({ siteId, facts });
    });
    return () => {
      stale = true;
    };
  }, [siteId, version]);
  return state.siteId === siteId ? state.facts : {};
}

export type BlockerKey = 'action' | 'noDate' | 'notAgreed' | 'atRisk' | 'case';
export interface DateBlocker {
  readonly key: string;
  readonly kind: BlockerKey;
  readonly text?: string;
  readonly due?: string;
}

/** What stands between the store and its installation date; empty once it is installed. */
export function dateBlockers(f: StoreFacts): DateBlocker[] {
  const { life } = f;
  if (life?.steps.some((s) => s.step === 'installed')) return [];
  return [
    ...(f.actions ?? [])
      .filter((a) => a.overdue)
      .map((a) => ({ key: a.id, kind: 'action' as const, text: a.title, due: a.due })),
    ...(life && !life.plannedInstallationDate ? [{ key: 'noDate', kind: 'noDate' as const }] : []),
    ...(life?.plannedInstallationDate && life.readinessAtRisk
      ? [{ key: 'atRisk', kind: 'atRisk' as const }]
      : []),
    ...(life?.plannedInstallationDate && !life.installationAgreedOn
      ? [{ key: 'agreed', kind: 'notAgreed' as const }]
      : []),
    ...(f.cases ?? [])
      .filter((c) => c.priority === 'P0' || c.priority === 'P1')
      .map((c) => ({ key: c.id, kind: 'case' as const, text: `${c.number} ${c.title}` })),
  ];
}

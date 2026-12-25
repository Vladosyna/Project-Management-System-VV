// One project's life cycle as people read it (E3): the stage (last base step reached), its gates passed / current /
// not started, working days to installation and R9 readiness. Shared by the Lifecycle tab (siteLifecycle) and the
// programme tracker (E11 AC3) so both always say the same.
import { installationPlanRule } from '../rules/installation-plan.config.ts';
import { stepOf } from '../rules/installation-plan.ts';
import { camerasToRecord } from '../rules/installed-to-record.ts';
import { isPoGate, typedStepCounts } from '../rules/po-gate.ts';
import { readinessAtRisk } from '../rules/readiness.ts';
import { workingDaysToInstallation } from './installation-countdown.ts';

interface Gate {
  readonly key: string;
  readonly name: string;
  readonly order: number;
  readonly readinessDays?: number | undefined;
}

/** The gate keys a commercial record can pass (keys are free text in gate templates). */
export function gateCoverage(c: { po: string | null; dpia: string | null; lpa: string | null } | undefined) {
  return c ? { po: c.po, client_po: c.po, dpia: c.dpia, lpa: c.lpa } : {};
}

export function lifecycleView(input: {
  readonly steps: readonly {
    readonly step: string;
    readonly doneOn: string;
    readonly note?: string | null;
  }[];
  readonly gates: readonly Gate[];
  readonly plannedInstallationDate: string | null;
  readonly countryCode: string;
  readonly now: Date;
  /** Cameras linked to the store. */
  readonly cameras?: { readonly linked: number; readonly up: number } | undefined;
  /** Gate key → date the commercial records cover it (Vlad, 9 Dec): a confirmed PO, an approved DPIA / LPA. */
  readonly covered?: Readonly<Record<string, string | null>>;
}) {
  const covered = Object.entries(input.covered ?? {}).filter(([, d]) => d !== null) as [string, string][];
  const ofSteps = Object.entries(installationPlanRule.gatePassedByStep).flatMap(([gate, step]) =>
    input.steps.filter((s) => s.step === step).map((s) => [gate, s.doneOn] as [string, string]),
  );
  // R48, D-84: a step typed on the PO gate passes it only with a confirmed PO, or when a director closed it.
  const typed = input.steps.filter(
    (s) => typedStepCounts(s.step, s.note) || covered.some(([k]) => k === s.step),
  );
  const steps = [
    ...typed,
    ...[...covered, ...ofSteps]
      .filter(([k]) => !typed.some((s) => s.step === k))
      .map(([step, doneOn]) => ({ step, doneOn })),
  ];
  const reached = steps.map((s) => s.step);
  const gates = [...input.gates].sort((a, b) => a.order - b.order);
  const firstOpen = gates.find((g) => !reached.includes(g.key))?.key;
  const daysTo = workingDaysToInstallation(input.plannedInstallationDate, input.now, input.countryCode);
  const templateDays = gates.find((g) => g.readinessDays !== undefined)?.readinessDays;
  return {
    stage: [...installationPlanRule.baseSteps].reverse().find((s) => reached.includes(s)) ?? null,
    gates: gates.map((g) => ({
      key: g.key,
      name: g.name,
      /** What to record to pass it: the gate itself, or the base step that says the same. */
      step: stepOf(g.key),
      /** R48: without a confirmed PO only a director closes it, with a reason. */
      needsPo: isPoGate(g.key) && !reached.includes(g.key),
      status: reached.includes(g.key)
        ? ('passed' as const)
        : g.key === firstOpen
          ? ('current' as const)
          : ('not_started' as const),
      doneOn: steps.find((s) => s.step === g.key)?.doneOn ?? null,
    })),
    plannedInstallationDate: input.plannedInstallationDate,
    workingDaysToInstallation: daysTo,
    /** Linked cameras while the installation, whose day has come, is not recorded; 0 = nothing to record. */
    camerasToRecord: camerasToRecord({
      cameras: input.cameras,
      workingDaysToInstallation: daysTo,
      reached,
    }),
    readinessAtRisk: readinessAtRisk({ workingDaysToInstallation: daysTo, reached, templateDays }),
  };
}

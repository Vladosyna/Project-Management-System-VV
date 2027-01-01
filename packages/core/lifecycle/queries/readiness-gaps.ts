// lifecycle.readinessGaps.read — the hourly R9 run (domain/rules.md R9, P0; SOP-DEL-04 steps 6–7: readiness confirmed
// in writing before installation, no one travels to a site that has not confirmed it). Every active project, with r9
// set when the planned installation is within the readiness window — the gate template's days, else the rule
// default — and readiness is not confirmed; never once the project reached readinessRule.alertEndsAt (installed).
// Read in three queries whatever the number of projects (review of #121), the same way as the programme tracker.
// R32 (D-47): r32 set when the planned installation is 20 working days away or closer and readiness is not confirmed.
// R31 (D-34 C3): r31 lists the D−2 readiness checklist items without photo or written evidence at D−2 or closer.
// R8 (D-44 (4)): r8 set when the planned installation is 20 working days away or closer and the date is not agreed.
// R7 (SOP-DEL-04; Vlad 29 Nov): r7 set when card_requested is 10 calendar days old or more and the card is not complete.
// R4: r4 set when the planned installation day has passed and the installation is not recorded.
// R53 (SOP-DEL-04 §3 step 6; Vlad 26 Dec): r53 names the readiness check to do with the client now, 14 or 7 calendar days
// before the planned installation, and what its checklist still leaves open (null = no checklist).
// R54 (SOP-DEL-04 §3 step 4; Vlad 27 Dec): r54 is set when the card came back 2 working days ago or more and its check is
// not recorded, with what the store's forms still miss (null = no form with site data).
// R55 (step 7): r55 set when the planned installation is 1 working day away or less, ready, without a go/no-go.
// R56 (SOP-DEL-03 §5.1; Vlad 1 Jan): r56 is the installation day, from the next working day, while the installation visit
// has no record.
// R57 (SOP-DEL-03 §3): r57 set from 3 working days before the planned installation: security and the facility manager are
// to be told who comes, where and when.
// The system actor only.
import { z } from 'zod';
import { localDateIn } from '../../calendar/index.ts';
import { siteDataProgress } from '../../forms/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { asChecklist } from '../open-readiness.ts';
import { lifecyclePermissions } from '../permissions.ts';
import {
  activeSites,
  activeStepsOf,
  activeTemplates,
  pickTemplate,
  readinessItemsOf,
  sitesWithInstallationVisit,
} from '../repository.ts';
import { dateNotAgreedAtD20 } from '../rules/agreed-date.ts';
import { cardCheckDue } from '../rules/card-check.ts';
import { cardMissingAfterRequest } from '../rules/card-request.ts';
import { goNoGoDue } from '../rules/go-no-go-due.ts';
import { installationLate } from '../rules/late-installation.ts';
import { readinessCheckDue } from '../rules/readiness-check.ts';
import { readinessRule } from '../rules/readiness.config.ts';
import { readinessMissingAtD20 } from '../rules/readiness-d20.ts';
import { readinessEvidenceRule } from '../rules/readiness-evidence.config.ts';
import { readinessItemsWithoutEvidence } from '../rules/readiness-evidence.ts';
import { stepChecklist } from '../rules/step-checklist.ts';
import { visitNoticeDue } from '../rules/visit-notice.ts';
import { visitRecordMissing } from '../rules/visit-record.ts';
import { gateCoverage, lifecycleView } from './lifecycle-view.ts';
import { commercialCoverage } from '../../commercial/index.ts';

export const readinessGaps = defineQuery({
  name: 'lifecycle.readinessGaps.read',
  permission: lifecyclePermissions.readinessGaps,
  input: z.object({}),
  handle: async (ctx) => {
    const sites = await activeSites(ctx.tx);
    const steps = await activeStepsOf(
      ctx.tx,
      sites.map((s) => s.id),
    );
    const templates = await activeTemplates(ctx.tx);
    const coverage = await commercialCoverage(ctx.tx);
    const items = await readinessItemsOf(
      ctx.tx,
      sites.map((s) => s.id),
      { type: readinessEvidenceRule.itemType },
    );
    const visited = await sitesWithInstallationVisit(
      ctx.tx,
      sites.map((s) => s.id),
    );
    const cardChecks = new Map<string, { received: string; missing: string[] | null }>();
    for (const s of sites) {
      const received = cardCheckDue({
        steps: steps.filter((st) => st.siteId === s.id),
        today: localDateIn(ctx.now, 'UTC'),
        countryCode: s.countryCode,
      });
      if (received === null) continue;
      const data = await siteDataProgress(ctx.tx, s);
      cardChecks.set(s.id, { received, missing: data?.open.map((o) => o.labelEn) ?? null });
    }
    return sites.map((s) => {
      const mine = steps.filter((st) => st.siteId === s.id);
      const own = items.filter((i) => i.siteId === s.id);
      const check = readinessCheckDue({
        plannedInstallationDate: s.plannedInstallationDate,
        today: localDateIn(ctx.now, 'UTC'),
        reached: mine.map((st) => st.step),
      });
      const view = lifecycleView({
        steps: mine,
        gates: pickTemplate(templates, s)?.gates ?? [],
        plannedInstallationDate: s.plannedInstallationDate,
        countryCode: s.countryCode,
        now: ctx.now,
        covered: gateCoverage(coverage.get(s.id)),
      });
      return {
        siteId: s.id,
        projectId: s.projectId,
        r9: view.readinessAtRisk && !mine.some((st) => st.step === readinessRule.alertEndsAt),
        r32: readinessMissingAtD20({
          workingDaysToInstallation: view.workingDaysToInstallation,
          reached: mine.map((st) => st.step),
        }),
        r4: installationLate({
          workingDaysToInstallation: view.workingDaysToInstallation,
          reached: mine.map((st) => st.step),
          readinessAtRisk: view.readinessAtRisk,
        }),
        r8: dateNotAgreedAtD20({
          workingDaysToInstallation: view.workingDaysToInstallation,
          agreedOn: s.installationAgreedOn,
          reached: mine.map((st) => st.step),
        }),
        r7: cardMissingAfterRequest({ steps: mine, now: ctx.now }),
        r31: readinessItemsWithoutEvidence({
          workingDaysToInstallation: view.workingDaysToInstallation,
          reached: mine.map((st) => st.step),
          items: own.filter((i) => i.dueOffset === readinessEvidenceRule.itemDueOffset),
        }),
        r54: cardChecks.get(s.id) ?? null,
        r56: visitRecordMissing({
          steps: mine,
          recorded: visited.has(s.id),
          today: localDateIn(ctx.now, 'UTC'),
          countryCode: s.countryCode,
        }),
        r57: visitNoticeDue({
          workingDaysToInstallation: view.workingDaysToInstallation,
          reached: mine.map((st) => st.step),
        }),
        r55: goNoGoDue({
          workingDaysToInstallation: view.workingDaysToInstallation,
          reached: mine.map((st) => st.step),
          readinessAtRisk: view.readinessAtRisk,
        }),
        r53:
          check === null
            ? null
            : {
                days: check,
                open:
                  stepChecklist('readiness_confirmed', s.standard, asChecklist(own))?.open.map(
                    (i) => i.labelEn,
                  ) ?? null,
              },
        plannedInstallationDate: s.plannedInstallationDate,
        workingDaysToInstallation: view.workingDaysToInstallation,
      };
    });
  },
});

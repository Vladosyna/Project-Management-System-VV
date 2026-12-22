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
// The system actor only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import {
  activeSites,
  activeStepsOf,
  activeTemplates,
  pickTemplate,
  readinessItemsOf,
} from '../repository.ts';
import { dateNotAgreedAtD20 } from '../rules/agreed-date.ts';
import { cardMissingAfterRequest } from '../rules/card-request.ts';
import { installationLate } from '../rules/late-installation.ts';
import { readinessRule } from '../rules/readiness.config.ts';
import { readinessMissingAtD20 } from '../rules/readiness-d20.ts';
import { readinessEvidenceRule } from '../rules/readiness-evidence.config.ts';
import { readinessItemsWithoutEvidence } from '../rules/readiness-evidence.ts';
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
      { type: readinessEvidenceRule.itemType, dueOffset: readinessEvidenceRule.itemDueOffset },
    );
    return sites.map((s) => {
      const mine = steps.filter((st) => st.siteId === s.id);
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
          items: items.filter((i) => i.siteId === s.id),
        }),
        plannedInstallationDate: s.plannedInstallationDate,
        workingDaysToInstallation: view.workingDaysToInstallation,
      };
    });
  },
});

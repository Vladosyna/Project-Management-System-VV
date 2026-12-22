// lifecycle.formReminders.read — R34, R35, R38, R39 (D-37, market-input-in-ocs.md §6), for the hourly alert run: what the
// market still owes on each open store's form, and whether it is time to remind the PM. The system actor only.
import { z } from 'zod';
import { calendarOfCountry, localDateIn, workingDaysBetween } from '../../calendar/index.ts';
import { owedForms } from '../../forms/index.ts';
import { defineQuery } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSites, goNoGoSteps } from '../repository.ts';
import { formRemindersRule as rule } from '../rules/form-reminders.config.ts';
import { workingDaysToInstallation } from './installation-countdown.ts';

export const formReminders = defineQuery({
  name: 'lifecycle.formReminders.read',
  permission: lifecyclePermissions.formReminders,
  input: z.object({}),
  handle: async (ctx) => {
    const forms = await owedForms(ctx.tx, ctx.now);
    const sites = new Map((await activeSites(ctx.tx)).map((s) => [s.id, s]));
    const steps = await goNoGoSteps(ctx.tx, [...new Set(forms.map((f) => f.siteId))]);
    const today = localDateIn(ctx.now, 'UTC');
    return forms.flatMap((f) => {
      const store = sites.get(f.siteId);
      if (!store) return [];
      const installed = steps.some((s) => s.siteId === f.siteId && s.step === rule.endsAt && !s.archivedAt);
      const since = (at: Date | null) =>
        at ? workingDaysBetween(localDateIn(at, 'UTC'), today, calendarOfCountry(store.countryCode)) : -1;
      const days = workingDaysToInstallation(store.plannedInstallationDate, ctx.now, store.countryCode);
      const due = f.missing.filter(
        (m) => m.dueOffset === rule.incompleteDue || (m.dueOffset === null && m.type !== 'checklist_item'),
      );
      const overdue = f.promised.filter((p) => p.on < today);
      return [
        {
          siteId: f.siteId,
          projectId: store.projectId,
          requestId: f.requestId,
          revision: f.revision,
          plannedInstallationDate: store.plannedInstallationDate,
          r34: !installed && f.notStarted && since(f.sentAt) >= rule.notStartedDays,
          r35: !installed && days !== null && days <= rule.incompleteDays ? due.map((m) => m.labelEn) : [],
          /** One reminder per form, by the latest day that passed: another promise falling due replaces it. */
          r38:
            overdue.length > 0
              ? {
                  day:
                    overdue
                      .map((p) => p.on)
                      .sort()
                      .at(-1) ?? '',
                  items: overdue.map((p) => p.labelEn),
                }
              : null,
          promisedDays: f.promisedDays,
          r39: !installed && since(f.returnedAt) >= rule.notCorrectedDays,
        },
      ];
    });
  },
});

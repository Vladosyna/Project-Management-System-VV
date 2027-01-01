// lifecycle.visitNotice.read — SOP-DEL-03 §3, communication norms §2: the letter that tells a store who comes, where and
// when (R57), for a person to open in the own mail program, check, address and send. OCS never sends it (rule 4).
// D-101: it names the confirmed crew of that day, never their company (rule 5). Without one the PM writes them in, and an AI
// agent never reads them.
import { z } from 'zod';
import { installerFacts } from '../../forms/index.ts';
import { crewOfVisit } from '../../installers/index.ts';
import { defineQuery, NotFound, RuleViolation } from '../../kernel/index.ts';
import { lifecyclePermissions } from '../permissions.ts';
import { activeSteps, findActiveSite, scheduleSites } from '../repository.ts';
import { visitNoticeRule as rule } from '../rules/visit-notice.config.ts';

const longDay = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date(date));

export const visitNotice = defineQuery({
  name: 'lifecycle.visitNotice.read',
  permission: lifecyclePermissions.visitNotice,
  input: z.object({ siteId: z.uuid() }),
  handle: async (ctx, { siteId }) => {
    const store = await findActiveSite(ctx.tx, siteId);
    const [shown] = await scheduleSites(ctx.tx, siteId);
    if (!store) throw new NotFound('site', siteId);
    // The same day as on the schedule: the planned one, else the tentative one the PM wrote there.
    const date = shown?.planned ?? shown?.saved?.date;
    if (!shown || !date) throw new RuleViolation(rule.cite, 'plan the installation first');
    if ((await activeSteps(ctx.tx, siteId)).some((s) => s.step === rule.endsAt))
      throw new RuleViolation(rule.cite, 'the store is installed already');
    const { facts } = await installerFacts(ctx.tx, store);
    const answer = (key: string) => facts.find((f) => f.key === key && f.answer !== null)?.answer;
    const address = [answer('street'), answer('zip'), shown.cityName].filter(Boolean).join(', ');
    const time = shown.saved?.date === date ? shown.saved.localTime : null;
    const crew = ctx.actor.via === undefined ? await crewOfVisit(ctx.tx, siteId, date) : [];
    const person = (m: (typeof crew)[number]) =>
      [
        `- ${m.firstName} ${m.lastName}`,
        `mobile ${m.phone}`,
        ...(m.vehicle ? [`vehicle ${m.vehicle}`] : []),
        ...(m.passport ? [`passport ${m.passport}`] : []),
      ].join(', ');
    const lines = [
      'Hello,',
      '',
      `We will install the people counting sensors at ${shown.name}. Please tell the security team and the facility manager before the visit.`,
      '',
      `When: ${longDay(date)}${time ? `, from ${time} local time` : ''}`,
      `Where: ${shown.name}, ${address}`,
      ...(crew.length > 0
        ? ['Who:', ...crew.map(person)]
        : ['Who: [first and last name, mobile phone and vehicle registration number of each person]']),
      '',
      'Please reply with:',
      '- who will meet the team on site, with a phone number;',
      '- anything the team needs to get in: registration, badges, documents or safety rules.',
      '',
      'If this day does not suit the store, please tell us as soon as you can.',
      '',
    ];
    return {
      projectId: shown.projectId,
      subject: `Installation visit on ${longDay(date)}: ${shown.name}`,
      text: lines.join('\n'),
    };
  },
});

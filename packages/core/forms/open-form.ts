// forms — opens a form for a store, shared by forms.request.open and forms.storeProposal.decide (a command never calls
// another command). The template must apply to the store (D-37 §1); one active request per store and template name,
// whatever the version.
import { type CommandContext, Conflict, NotFound, RuleViolation } from '../kernel/index.ts';
import { activeRequest, activeStore, activeTemplate, insertRequest } from './repository.ts';
import { templateFits } from './scope.ts';

export async function openForm(
  ctx: CommandContext,
  i: { readonly siteId: string; readonly templateId: string; readonly dueOn?: string | undefined },
) {
  const store = await activeStore(ctx.tx, i.siteId);
  if (!store) throw new NotFound('site', i.siteId);
  const template = await activeTemplate(ctx.tx, i.templateId);
  if (!template) throw new NotFound('form_template', i.templateId);
  if (!templateFits(template, store))
    throw new RuleViolation('D-37 §1', 'the template is for another client, programme or country');
  if (await activeRequest(ctx.tx, store.id, template.name))
    throw new Conflict('this store already has an active request on this form (any version)');
  const row = {
    id: ctx.newId(),
    clientId: store.clientId,
    siteId: store.id,
    templateId: template.id,
    dueOn: i.dueOn ?? null,
    status: 'not_started' as const,
    createdBy: ctx.actor.id,
    createdAt: ctx.now,
  };
  if (!(await insertRequest(ctx.tx, row))) throw new Conflict('someone else opened this request; reload');
  ctx.emit('forms.request.opened', { requestId: row.id, siteId: store.id }, store.clientId);
  return row;
}

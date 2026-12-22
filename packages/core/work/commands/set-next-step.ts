// work.action.setNextStep — D-69 (2): a director or PM chooses which open action is the store's next step. It keeps its
// owner and date; the one chosen before stays an ordinary action.
import { z } from 'zod';
import { Conflict, defineCommand, NotFound } from '../../kernel/index.ts';
import { workPermissions } from '../permissions.ts';
import { chooseNextStep, lockActiveAction } from '../repository.ts';

export const setNextStep = defineCommand({
  name: 'work.action.setNextStep',
  permission: workPermissions.setNextStep,
  input: z.object({ actionId: z.uuid() }),
  describe: (i) => `Make action ${i.actionId} the next step of its store`,
  handle: async (ctx, i) => {
    const current = await lockActiveAction(ctx.tx, i.actionId);
    if (!current?.siteId) throw new NotFound('action', i.actionId);
    if (current.status === 'done' || current.status === 'cancelled')
      throw new Conflict(`Action "${current.title}" is already ${current.status}`);
    if (current.isNextStep) throw new Conflict(`Action "${current.title}" is already the next step`);
    const previous = await chooseNextStep(ctx.tx, current.siteId, current.id);
    ctx.emit(
      'work.action.nextStepSet',
      { actionId: current.id, siteId: current.siteId, previous },
      current.clientId,
    );
    return {
      result: { id: current.id },
      audit: {
        objectType: 'action',
        objectId: current.id,
        clientId: current.clientId,
        before: { nextStep: previous },
        after: { nextStep: current.id },
      },
    };
  },
});

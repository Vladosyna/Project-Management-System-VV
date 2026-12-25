// org.calibrationApproval.set — D-98: whether a client approves every calibration in its own system and opens access for
// some hours (its stores then wait for it), or none is asked (default). Directors only.
import { z } from 'zod';
import { defineCommand, NotFound } from '../../kernel/index.ts';
import { orgPermissions } from '../permissions.ts';
import { lockActiveClient, setClientCalibrationApproval } from '../repository.ts';

export const setCalibrationApproval = defineCommand({
  name: 'org.calibrationApproval.set',
  permission: orgPermissions.setCalibrationApproval,
  input: z.object({ clientId: z.uuid(), required: z.boolean() }),
  describe: (i) => `Client ${i.clientId} ${i.required ? 'approves' : 'does not approve'} calibrations first`,
  handle: async (ctx, i) => {
    const current = await lockActiveClient(ctx.tx, i.clientId);
    if (!current) throw new NotFound('client', i.clientId);
    await setClientCalibrationApproval(ctx.tx, current.id, i.required);
    ctx.emit('org.client.calibrationApprovalSet', { clientId: current.id, required: i.required }, current.id);
    return {
      result: { clientId: current.id, required: i.required },
      audit: {
        objectType: 'client',
        objectId: current.id,
        clientId: current.id,
        before: { calibrationApproval: current.calibrationApproval },
        after: { calibrationApproval: i.required },
      },
    };
  },
});

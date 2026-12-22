// forms.storeProposals.read — MI-5 (D-37 decision 1): the stores markets proposed that wait for a person's decision.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { formsPermissions } from '../permissions.ts';
import { openStoreProposals } from '../repository.ts';

export const storeProposals = defineQuery({
  name: 'forms.storeProposals.read',
  permission: formsPermissions.storeProposals,
  input: z.object({}),
  handle: (ctx) => openStoreProposals(ctx.tx),
});

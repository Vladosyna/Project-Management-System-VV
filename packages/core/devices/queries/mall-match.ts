// devices.mallMatch.read — what the daily mall match needs (Vlad, 24 Dec): the stores not linked to a mall on the device
// platform yet (active, not closed) and the linked ones with their mall. System only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { devicesPermissions } from '../permissions.ts';
import { mallMatchInput } from '../repository.ts';

export const mallMatch = defineQuery({
  name: 'devices.mallMatch.read',
  permission: devicesPermissions.mallMatch,
  input: z.object({}),
  handle: (ctx) => mallMatchInput(ctx.tx),
});

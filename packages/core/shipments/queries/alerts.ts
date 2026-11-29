// shipments.alerts.read — the hourly alert run (domain/rules.md, D-34 N3): every confirmed active shipment per store it
// serves, flagged R2 (in transit, today > ETA + 3 days, no arrival confirmation) and R28 (held in customs). Only
// confirmed shipments count: a proposal is not yet a fact. The system actor only.
import { z } from 'zod';
import { defineQuery } from '../../kernel/index.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { confirmedShipments } from '../repository.ts';
import { customsHoldRule } from '../rules/not-received.config.ts';
import { notReceived } from '../rules/not-received.ts';

export const alerts = defineQuery({
  name: 'shipments.alerts.read',
  permission: shipmentsPermissions.alerts,
  input: z.object({}),
  handle: async (ctx) => {
    const today = ctx.now.toISOString().slice(0, 10);
    return (await confirmedShipments(ctx.tx)).map((s) => ({
      ...s,
      r2: notReceived(s, today),
      r28: s.status === customsHoldRule.status,
    }));
  },
});

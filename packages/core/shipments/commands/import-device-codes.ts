// shipments.deviceCode.import — E14 (Vlad's item 5 on #161): import device IDs with their serial numbers, from a
// factory list (CSV) or typed by hand.
// Device IDs and SNs are matched without case. A pair already known is unchanged; a device ID linked to another SN, an SN
// linked to another device ID, or a device ID equal to another device's SN (and the reverse) is reported and never
// overwritten (a wrong pair is archived first, later). D-77: the MAC address comes with the list; a list read again adds the MAC
// that was missing, and devices shipped before get their device ID here. One audit event for the batch.
// D-86: the system loads the platform's list once a day; a day with nothing new leaves no audit event.
import { z } from 'zod';
import { defineCommand, Forbidden } from '../../kernel/index.ts';
import { linkWaiting } from '../packing.ts';
import { shipmentsPermissions } from '../permissions.ts';
import { normaliseMac } from '../../devices/index.ts';
import { codesMatching, insertDeviceCodes, setCodeMac } from '../repository.ts';

const code = z.string().trim().min(1).max(100);

export const importDeviceCodes = defineCommand({
  name: 'shipments.deviceCode.import',
  permission: shipmentsPermissions.importDeviceCodes,
  input: z.object({
    codes: z
      .array(z.object({ deviceId: code, sn: code, model: code.optional(), mac: code.optional() }))
      .min(1)
      .max(5000),
    source: z.enum(['factory_list', 'manual']),
  }),
  describe: (i) => `Import ${String(i.codes.length)} device code(s) (${i.source})`,
  handle: async (ctx, i) => {
    const system = ctx.actor.kind === 'system';
    if (ctx.actor.via !== undefined && !system)
      throw new Forbidden(
        'shipments.deviceCode.import (an AI agent proposes it with work.proposal.create; a person accepts)',
      );
    const up = (s: string) => s.toUpperCase();
    const known = await codesMatching(
      ctx.tx,
      i.codes.flatMap((c) => [up(c.deviceId), up(c.sn)]),
    );
    const byId = new Map(known.map((k) => [up(k.deviceId), k]));
    const bySn = new Map(known.map((k) => [up(k.sn), k]));
    const conflicts: { deviceId: string; sn: string; reason: string }[] = [];
    const fresh = new Map<
      string,
      { deviceId: string; sn: string; model?: string | undefined; mac: string | undefined }
    >();
    const taken = new Set<string>(); // device IDs and SNs of this list's new pairs, upper case
    let unchanged = 0;
    let macsAdded = 0;
    for (const raw of i.codes) {
      const c = { ...raw, mac: raw.mac ? normaliseMac(raw.mac) : undefined };
      if (raw.mac && !c.mac) {
        conflicts.push({ ...raw, reason: `not a MAC address: ${raw.mac}` });
        continue;
      }
      const pair = byId.get(up(c.deviceId));
      const sn = bySn.get(up(c.sn));
      if (pair && up(pair.sn) === up(c.sn)) {
        if (c.mac && pair.mac && c.mac !== pair.mac)
          conflicts.push({ ...c, reason: `MAC is ${pair.mac} in the list so far` });
        else if (c.mac && !pair.mac) {
          await setCodeMac(ctx.tx, pair.sn, c.mac);
          macsAdded += 1;
        } else unchanged += 1;
      } else if (pair) conflicts.push({ ...c, reason: `device ID linked to ${pair.sn}` });
      else if (sn) conflicts.push({ ...c, reason: `SN linked to device ID ${sn.deviceId}` });
      else if (bySn.has(up(c.deviceId)))
        conflicts.push({
          ...c,
          reason: `device ID is the SN of device ID ${bySn.get(up(c.deviceId))?.deviceId ?? ''}`,
        });
      else if (byId.has(up(c.sn)))
        conflicts.push({ ...c, reason: `SN is the device ID of ${byId.get(up(c.sn))?.sn ?? ''}` });
      else if (taken.has(up(c.deviceId)) || taken.has(up(c.sn)) || up(c.deviceId) === up(c.sn))
        conflicts.push({ ...c, reason: 'twice in this list' });
      else {
        fresh.set(up(c.deviceId), c);
        taken.add(up(c.deviceId)).add(up(c.sn));
      }
    }
    const rows = [...fresh.values()].map((c) => ({
      deviceId: c.deviceId,
      sn: c.sn,
      model: c.model ?? null,
      mac: c.mac ?? null,
      source: i.source,
      createdBy: ctx.actor.id,
      createdAt: ctx.now,
    }));
    await insertDeviceCodes(ctx.tx, rows);
    const { linked, refused } = await linkWaiting(ctx.tx);
    conflicts.push(...refused);
    const quiet = system && rows.length + macsAdded + linked.length === 0;
    if (!quiet)
      ctx.emit('shipments.deviceCodes.imported', { added: rows.length, conflicts: conflicts.length }, null);
    return {
      result: {
        added: rows.length,
        unchanged,
        macsAdded,
        /** Shipped devices that got their device ID. */
        linked: linked.length,
        conflicts: conflicts.map(({ deviceId, sn, reason }) => ({ deviceId, sn, reason })),
      },
      audit: quiet
        ? null
        : {
            objectType: 'device_code',
            objectId: rows[0]?.deviceId ?? 'none',
            clientId: null,
            before: null,
            after: {
              source: i.source,
              added: rows.map((r) => [r.deviceId, r.sn]),
              macsAdded,
              linked,
              conflicts,
            },
          },
    };
  },
});

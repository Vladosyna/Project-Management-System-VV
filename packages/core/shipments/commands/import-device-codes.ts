// shipments.deviceCode.import — E14 (Vlad's item 5 on #161): import device label codes with their serial numbers, from a
// factory list (CSV) or typed by hand. Labels and SNs are matched without case. A pair already known is unchanged; a label
// linked to another SN, an SN linked to another label, or a label equal to another device's SN (and the reverse) is
// reported and never overwritten (a wrong pair is archived first, later). D-77: the MAC address comes with the list; a list
// read again adds the MAC that was missing. The label is the CPU number in the QR code. Devices shipped by CPU
// number only get their serial number here. One audit event for the batch.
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
      .array(z.object({ labelCode: code, sn: code, model: code.optional(), mac: code.optional() }))
      .min(1)
      .max(5000),
    source: z.enum(['factory_list', 'manual']),
  }),
  describe: (i) => `Import ${String(i.codes.length)} device code(s) (${i.source})`,
  handle: async (ctx, i) => {
    if (ctx.actor.via !== undefined)
      throw new Forbidden('shipments.deviceCode.import (a person, not an AI agent)');
    const up = (s: string) => s.toUpperCase();
    const known = await codesMatching(
      ctx.tx,
      i.codes.flatMap((c) => [up(c.labelCode), up(c.sn)]),
    );
    const byLabel = new Map(known.map((k) => [up(k.labelCode), k]));
    const bySn = new Map(known.map((k) => [up(k.sn), k]));
    const conflicts: { labelCode: string; sn: string; reason: string }[] = [];
    const fresh = new Map<
      string,
      { labelCode: string; sn: string; model?: string | undefined; mac: string | undefined }
    >();
    const taken = new Set<string>(); // labels and SNs of this list's new pairs, upper case
    let unchanged = 0;
    let macsAdded = 0;
    for (const raw of i.codes) {
      const c = { ...raw, mac: raw.mac ? normaliseMac(raw.mac) : undefined };
      if (raw.mac && !c.mac) {
        conflicts.push({ ...raw, reason: `not a MAC address: ${raw.mac}` });
        continue;
      }
      const label = byLabel.get(up(c.labelCode));
      const sn = bySn.get(up(c.sn));
      if (label && up(label.sn) === up(c.sn)) {
        if (c.mac && label.mac && c.mac !== label.mac)
          conflicts.push({ ...c, reason: `MAC is ${label.mac} in the list so far` });
        else if (c.mac && !label.mac) {
          await setCodeMac(ctx.tx, label.sn, c.mac);
          macsAdded += 1;
        } else unchanged += 1;
      } else if (label) conflicts.push({ ...c, reason: `label linked to ${label.sn}` });
      else if (sn) conflicts.push({ ...c, reason: `SN linked to label ${sn.labelCode}` });
      else if (bySn.has(up(c.labelCode)))
        conflicts.push({
          ...c,
          reason: `label is the SN of label ${bySn.get(up(c.labelCode))?.labelCode ?? ''}`,
        });
      else if (byLabel.has(up(c.sn)))
        conflicts.push({ ...c, reason: `SN is the label of ${byLabel.get(up(c.sn))?.sn ?? ''}` });
      else if (taken.has(up(c.labelCode)) || taken.has(up(c.sn)) || up(c.labelCode) === up(c.sn))
        conflicts.push({ ...c, reason: 'twice in this list' });
      else {
        fresh.set(up(c.labelCode), c);
        taken.add(up(c.labelCode)).add(up(c.sn));
      }
    }
    const rows = [...fresh.values()].map((c) => ({
      labelCode: c.labelCode,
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
    ctx.emit('shipments.deviceCodes.imported', { added: rows.length, conflicts: conflicts.length }, null);
    return {
      result: {
        added: rows.length,
        unchanged,
        macsAdded,
        /** Shipped devices that got their serial number. */
        linked: linked.length,
        conflicts: conflicts.map(({ labelCode, sn, reason }) => ({ labelCode, sn, reason })),
      },
      audit: {
        objectType: 'device_code',
        objectId: rows[0]?.labelCode ?? 'none',
        clientId: null,
        before: null,
        after: {
          source: i.source,
          added: rows.map((r) => [r.labelCode, r.sn]),
          macsAdded,
          linked,
          conflicts,
        },
      },
    };
  },
});

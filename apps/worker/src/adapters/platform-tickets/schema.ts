// Response shapes of the ticket centre (D-65). Only the fields OCS keeps are listed: zod drops every other one, so
// contact names, phones and e-mails never leave the adapter. A changed field fails loudly.
import { z } from 'zod';

/** Every answer: { code, msg, data }. */
export const Envelope = z.object({ code: z.number(), data: z.unknown() });

export const TokenData = z.object({ token: z.string().min(1) });

export const Center = z.object({ id: z.number(), baseUrl: z.string(), token: z.string().nullish() });

/** They send '' and null for "nothing"; OCS keeps null. */
const text = z
  .string()
  .nullish()
  .transform((v) => (v?.trim() ? v : null));
const at = z.iso
  .datetime()
  .nullish()
  .transform((v) => v ?? null);

export const CenterTicket = z
  .object({
    ticketId: z.string().min(1),
    ticketTitle: text,
    description: text,
    category: text,
    priority: text,
    status: z.string().min(1),
    platformName: text,
    accountName: text,
    storeId: text,
    storeName: text,
    storeCode: text,
    deviceSerial: text,
    handlerName: text,
    reopenCount: z.number().nullish(),
    deadline: at,
    createdAt: z.iso.datetime(),
    resolvedAt: at,
    closedAt: at,
  })
  .transform((r) => ({
    externalId: r.ticketId,
    title: r.ticketTitle ?? r.ticketId,
    description: r.description,
    category: r.category,
    priority: r.priority,
    status: r.status,
    platformName: r.platformName,
    accountName: r.accountName,
    storeRef: r.storeId,
    storeName: r.storeName,
    storeCode: r.storeCode,
    deviceSn: r.deviceSerial,
    handlerName: r.handlerName,
    reopenCount: r.reopenCount ?? 0,
    deadline: r.deadline,
    ticketCreatedAt: r.createdAt,
    ticketResolvedAt: r.resolvedAt,
    ticketClosedAt: r.closedAt,
  }));
export type CenterTicket = z.output<typeof CenterTicket>;

export const Page = z.object({ records: z.array(CenterTicket), total: z.number() });

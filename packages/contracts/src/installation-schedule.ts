import { z } from 'zod';

export const installationStatuses = ['confirmed', 'tentative', 'unscheduled', 'blocked'] as const;
export type InstallationStatus = (typeof installationStatuses)[number];
const text = (length: number) => z.string().trim().min(1).max(length).nullable();

export const InstallationScheduleInput = z.object({
  siteId: z.uuid(),
  revision: z.uuid().nullable(),
  status: z.enum(installationStatuses),
  date: z.iso.date().nullable(),
  localTime: z.iso.time({ precision: -1 }).nullable(),
  owner: text(160),
  installer: text(160),
  nextStep: text(500),
  source: text(500),
});

export type InstallationScheduleInput = z.infer<typeof InstallationScheduleInput>;
export interface InstallationScheduleRow extends InstallationScheduleInput {
  readonly projectId: string;
  readonly name: string;
  readonly countryCode: string;
  readonly cityName: string;
}

import { z } from 'zod';

export const installationModels = ['G6', 'G6S', 'G6W'] as const;
export const installationNetworkModes = ['dhcp', 'static', 'reservation'] as const;

const ip = z.union([z.ipv4(), z.ipv6()]).nullable();
const optionalText = (max: number) => z.string().trim().min(1).max(max).nullable();

export const InstallationPointInput = z
  .object({
    siteId: z.uuid(),
    id: z.uuid().nullable(),
    revision: z.uuid().nullable(),
    pointCode: z.string().trim().min(1).max(60),
    location: optionalText(200),
    model: z.enum(installationModels),
    networkMode: z.enum(installationNetworkModes).nullable(),
    plannedIp: ip,
    plannedPort: optionalText(100),
    notes: optionalText(4000),
    actualSn: optionalText(100),
    actualIp: ip,
    actualPort: optionalText(100),
  })
  .refine(({ id, revision }) => (id === null) === (revision === null));

export type InstallationPointInput = z.infer<typeof InstallationPointInput>;
export type InstallationPoint = Omit<InstallationPointInput, 'id' | 'revision'> & {
  id: string;
  revision: string;
};

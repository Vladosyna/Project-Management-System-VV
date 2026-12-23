import { z } from 'zod';

const pointKey = z.object({ siteId: z.uuid(), proposalId: z.uuid() });
export const InstallationPointInput = pointKey
  .extend({
    id: z.uuid().nullable(),
    revision: z.uuid().nullable(),
    pointNo: z.number().int().min(1).max(10000),
    model: z.string().trim().min(1).max(100),
    location: z.string().trim().min(1).max(200).nullable(),
    /** D-82: the store, area or gate of the mall it is in. */
    zoneId: z.uuid().nullable().default(null),
  })
  .refine(({ id, revision }) => (id === null) === (revision === null));
export const InstallationPointRevision = pointKey.extend({ id: z.uuid(), revision: z.uuid() });
export const InstallAtPointInput = InstallationPointRevision.extend({
  /** A device of the client's list, or the code read from its label (D-81). */
  deviceId: z.uuid().nullable(),
  code: z.string().trim().min(1).max(500).nullable().default(null),
  note: z.string().trim().min(1).max(500).nullable(),
}).refine(({ deviceId, code }) => (deviceId === null) !== (code === null), 'name the device or its code');

export type InstallationPointInput = z.infer<typeof InstallationPointInput>;
export type InstallAtPointInput = z.infer<typeof InstallAtPointInput>;
export type InstallationPointRevision = z.infer<typeof InstallationPointRevision>;
export interface InstallationPointDevice {
  id: string;
  sn: string;
  model: string;
  ip: string | null;
  switchName: string | null;
  switchPort: string | null;
}
/** D-82: a store or area (`area`) or a gate of the mall; planned by hand until the platform lists it. */
export interface InstallationZone {
  id: string;
  kind: 'area' | 'gate';
  name: string;
  planned: boolean;
}
export interface InstallationPoint extends Omit<InstallationPointInput, 'id' | 'revision'> {
  id: string;
  revision: string;
  device: InstallationPointDevice | null;
  shipped: boolean;
  online: boolean;
  flags: ('notShipped' | 'modelMismatch' | 'otherSite' | 'missingDevice')[];
}
export interface InstallationWorkbench {
  proposal: { id: string; version: number; models: string[] } | null;
  points: InstallationPoint[];
  zones: InstallationZone[];
  devices: Pick<InstallationPointDevice, 'id' | 'sn' | 'model'>[];
  canEdit: boolean;
  job: { status: string; partnerLabel: string | null } | null;
}

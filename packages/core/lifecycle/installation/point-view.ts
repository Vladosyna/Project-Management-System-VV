import type { InstallationPoint } from '@ocs/contracts';
import type {
  activePoints,
  clientDevices,
  latestMovements,
  pointMovements,
  platformExceptions,
  siteShipments,
} from './repository.ts';

type Result<T extends (...args: never[]) => unknown> = Awaited<ReturnType<T>>;
interface Inputs {
  rows: Result<typeof activePoints>;
  devices: Result<typeof clientDevices>;
  movements: Result<typeof pointMovements>;
  latest: Result<typeof latestMovements>;
  shipments: Result<typeof siteShipments>;
  siteId: string;
  overdue: boolean;
  platform: Result<typeof platformExceptions>;
}

export function installationPointView(input: Inputs): InstallationPoint[] {
  const devices = new Map(input.devices.map((row) => [row.sn.toUpperCase(), row]));
  const shipments = new Map(input.shipments.map((row) => [row.sn, row.model]));
  const latest = new Map(input.latest.map((row) => [row.sn, row.id]));
  const movesByPoint = new Map(input.movements.toReversed().map((row) => [row.pointId, row]));
  const available = new Map<string, number>();
  for (const model of shipments.values()) {
    if (model) available.set(model, (available.get(model) ?? 0) + 1);
  }

  const result = input.rows.map((point): InstallationPoint => {
    const move = movesByPoint.get(point.id);
    const serial = move?.sn.toUpperCase();
    const linked = serial && latest.get(serial) === move?.id ? devices.get(serial) : undefined;
    const flags: InstallationPoint['flags'] = [];
    const shipped = linked ? shipments.has(linked.sn.toUpperCase()) : false;
    const observedElsewhere = linked && input.platform.elsewhere.get(linked.sn.toUpperCase());
    const omitted = linked && input.platform.omitted.get(linked.sn.toUpperCase());
    const otherStore = Boolean(
      linked &&
      ((linked.syncedAt !== null && linked.siteId !== input.siteId) ||
        (observedElsewhere && (!linked.syncedAt || observedElsewhere > linked.syncedAt))),
    );
    if (linked) {
      if (!shipped) flags.push('notShipped');
      if (linked.model !== point.model) flags.push('modelMismatch');
      if (otherStore) flags.push('otherSite');
      const shippedModel = shipments.get(linked.sn.toUpperCase());
      if (shippedModel) available.set(shippedModel, (available.get(shippedModel) ?? 0) - 1);
    } else if (input.overdue) flags.push('missingDevice');
    return {
      id: point.id,
      siteId: point.siteId,
      proposalId: point.proposalId,
      revision: point.revision,
      pointNo: point.pointNo,
      model: point.model,
      location: point.location,
      zoneId: point.zoneId,
      shipped,
      flags,
      device: linked
        ? {
            id: linked.id,
            sn: linked.sn,
            model: linked.model,
            ip: linked.ip,
            switchName: linked.switchName,
            switchPort: linked.switchPort,
          }
        : null,
      online: Boolean(
        linked?.syncedAt &&
        linked.siteId === input.siteId &&
        linked.platformStatus === 'online' &&
        !otherStore &&
        (!omitted || omitted <= linked.syncedAt),
      ),
    };
  });
  for (const point of result) {
    const remaining = available.get(point.model) ?? 0;
    if (!point.device && remaining > 0) {
      point.shipped = true;
      available.set(point.model, remaining - 1);
    }
  }
  return result;
}

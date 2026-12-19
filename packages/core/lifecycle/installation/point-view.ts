import type { InstallationPoint } from '@ocs/contracts';
import type {
  allPoints,
  clientDevices,
  latestMovements,
  pointMovements,
  platformExceptions,
  siteShipments,
} from './repository.ts';

type Result<T extends (...args: never[]) => unknown> = Awaited<ReturnType<T>>;
interface Inputs {
  rows: Result<typeof allPoints>;
  devices: Result<typeof clientDevices>;
  movements: Result<typeof pointMovements>;
  latest: Result<typeof latestMovements>;
  shipments: Result<typeof siteShipments>;
  proposalId: string;
  siteId: string;
  overdue: boolean;
  platform: Result<typeof platformExceptions>;
}

export function installationPointView(input: Inputs): InstallationPoint[] {
  const current = input.rows.filter(
    ({ point }) => point.proposalId === input.proposalId && !point.archivedAt,
  );
  const devices = new Map(input.devices.map((row) => [row.sn.toUpperCase(), row]));
  const shipments = new Map(input.shipments.map((row) => [row.sn, row.model]));
  const latest = new Map(input.latest.map((row) => [row.sn, row.id]));
  const movesByPoint = new Map(input.movements.toReversed().map((row) => [row.pointId, row]));
  const available = new Map<string, number>();
  for (const model of shipments.values()) {
    if (model) available.set(model, (available.get(model) ?? 0) + 1);
  }

  const result = current.map(({ point, version }): InstallationPoint => {
    const previous = input.rows.filter((row) => row.version < version && row.point.pointNo === point.pointNo);
    let move = movesByPoint.get(point.id);
    let proposalChanged = false;
    let predecessor = version - 1;
    for (const old of previous) {
      if (move || predecessor !== old.version) break;
      if (old.point.model !== point.model) {
        proposalChanged = previous.some(({ point }) => movesByPoint.has(point.id));
        break;
      }
      move = movesByPoint.get(old.point.id);
      predecessor--;
    }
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
    } else {
      if (proposalChanged) flags.push('proposalChanged');
      if (input.overdue) flags.push('missingDevice');
    }
    return {
      id: point.id,
      siteId: point.siteId,
      proposalId: point.proposalId,
      revision: point.revision,
      pointNo: point.pointNo,
      model: point.model,
      location: point.location,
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

// Crew passports job — D-101: a week after the visit the passport numbers of its crew are erased. A second run finds nothing.
import { erasePassports } from '@ocs/core/installers';
import { systemActor, type Kernel } from '@ocs/core/kernel';

export async function runCrewPassportsJob(kernel: Pick<Kernel, 'execute'>) {
  const { lists } = await kernel.execute(erasePassports, systemActor('crew-passports'), {}, 'system');
  return { erased: lists };
}

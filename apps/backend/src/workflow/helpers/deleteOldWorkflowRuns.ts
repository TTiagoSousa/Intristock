import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { readSettings } from './readSettings';

const DAY_MS = 24 * 60 * 60 * 1000;

/** As execuções acabadas há mais dias do que cada workflow guarda (`retentionDays`, por omissão 30). */
export async function deleteOldWorkflowRuns(
  repository: PrismaWorkflowRepository,
  now = new Date(),
): Promise<number> {
  let deleted = 0;
  for (const workflow of await repository.findAllSettings()) {
    const { retentionDays } = readSettings(workflow.settings);
    deleted += await repository.deleteFinishedRuns(
      workflow.id,
      new Date(now.getTime() - retentionDays * DAY_MS),
    );
  }
  return deleted;
}

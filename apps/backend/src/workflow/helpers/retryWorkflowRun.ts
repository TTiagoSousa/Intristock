import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { assertQueueRoom } from './assertQueueRoom';
import { isUniqueConflict } from './isUniqueConflict';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { buildRun } from './buildRun';
import { nodeProblems } from './parseGraph';
import { graphOf } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

const ALREADY_RETRIED = 'Esta execução já foi corrida outra vez';

/**
 * Corre outra vez uma execução que falhou ou se cancelou (runner e `workflows.run`):
 * os mesmos dados do gatilho com o desenho de agora (já com o que se corrigiu). Cada
 * execução só se repete uma vez (`retryOfId`, único: a segunda é 409). As ações são
 * idempotentes pela execução de origem (`originRunId`, a primeira da cadeia): a tarefa
 * ou o comentário que a primeira já fez não se fazem outra vez.
 */
export async function retryWorkflowRun(
  userId: string,
  companyId: string,
  workflowId: string,
  runId: string,
  deps: WorkflowDeps,
) {
  const { workflow } = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'run',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const original = await deps.workflowRepository.findRun(runId);
  if (!original || original.workflowId !== workflowId)
    throw new NotFoundException('Execução não encontrada');
  if (!['failed', 'cancelled'].includes(original.status))
    throw new BadRequestException(
      'Só se corre outra vez uma execução que falhou ou se cancelou',
    );
  if (await deps.workflowRepository.findRetryRun(original.id))
    throw new ConflictException(ALREADY_RETRIED);
  const graph = graphOf(workflow);
  if (nodeProblems(graph).length)
    throw new BadRequestException(
      'O desenho tem passos por preencher — completa-os antes de correr',
    );
  await assertQueueRoom(workflowId, deps.workflowRepository);
  const triggerData = (original.triggerData ?? {}) as Record<string, unknown>;
  const originRunId =
    typeof triggerData.originRunId === 'string' && triggerData.originRunId
      ? triggerData.originRunId
      : original.id;
  try {
    const run = await deps.workflowRepository.createRun({
      ...buildRun(
        workflow,
        graph,
        'retry',
        { ...triggerData, retryOf: original.id, originRunId },
        userId,
      ),
      retryOfId: original.id,
    });
    return { id: run.id, status: run.status };
  } catch (error) {
    // Duas repetições ao mesmo tempo: só a primeira entra
    if (isUniqueConflict(error)) throw new ConflictException(ALREADY_RETRIED);
    throw error;
  }
}

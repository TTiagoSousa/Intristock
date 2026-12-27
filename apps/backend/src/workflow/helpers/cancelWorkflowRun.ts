import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/**
 * Cancela uma execução em fila ou a correr (runner e `workflows.run`). O motor vê o
 * estado antes de cada passo: o que está a meio acaba, o resto não corre.
 */
export async function cancelWorkflowRun(
  userId: string,
  companyId: string,
  workflowId: string,
  runId: string,
  deps: WorkflowDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'run',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const run = await deps.workflowRepository.findRun(runId);
  if (!run || run.workflowId !== workflowId)
    throw new NotFoundException('Execução não encontrada');
  const cancelled = await deps.workflowRepository.updateRunIf(
    runId,
    ['queued', 'running'],
    {
      status: 'cancelled',
      finishedAt: new Date(),
      error: 'Cancelada à mão',
    },
  );
  if (!cancelled) throw new BadRequestException('Esta execução já acabou');
  return { id: runId, status: 'cancelled' };
}

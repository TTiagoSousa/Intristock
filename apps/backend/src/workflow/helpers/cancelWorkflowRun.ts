import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/**
 * Cancela uma execução em fila, a correr ou à espera (runner e `workflows.run`). O motor
 * vê o estado antes de cada passo: o que está a meio acaba, o resto não corre. As de
 * dentro dela (um «Para cada», um subworkflow à espera) cancelam-se também.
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
    ['queued', 'running', 'waiting'],
    {
      status: 'cancelled',
      finishedAt: new Date(),
      error: 'Cancelada à mão',
    },
  );
  if (!cancelled) throw new BadRequestException('Esta execução já acabou');
  // As de dentro, e as de dentro delas
  const queue = [runId];
  for (let depth = 0; queue.length && depth < 5; depth++) {
    const next: string[] = [];
    for (const id of queue)
      next.push(
        ...(await deps.workflowRepository.cancelChildRuns(
          id,
          'A execução de cima foi cancelada',
        )),
      );
    queue.splice(0, queue.length, ...next);
  }
  return { id: runId, status: 'cancelled' };
}

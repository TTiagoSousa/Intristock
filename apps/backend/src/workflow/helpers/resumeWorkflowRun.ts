import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/**
 * «Retomar agora» (runner e `workflows.run`), como no MyHomeLab: uma execução parada num
 * «Esperar» (ou à espera da próxima tentativa de um passo) continua já — a hora dela
 * passa a agora e o runner acorda-a na volta seguinte. A que espera pelas execuções de
 * dentro (um «Para cada», um subworkflow) não tem hora: continua quando elas acabarem.
 */
export async function resumeWorkflowRun(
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
  if (run.status !== 'waiting')
    throw new BadRequestException('Só uma execução à espera se pode retomar');
  if (!run.waitUntil)
    throw new BadRequestException(
      'Esta execução está à espera das execuções de dentro (um «Para cada» ou um subworkflow): continua sozinha quando acabarem',
    );
  const now = new Date();
  await deps.workflowRepository.resumeWaiting(runId, now);
  return { id: runId, status: 'waiting', waitUntil: now };
}

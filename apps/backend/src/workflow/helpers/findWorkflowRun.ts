import { NotFoundException } from '@nestjs/common';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { WorkflowDeps } from './workflowDeps';

/** Uma execução (runner): o desenho com que correu e cada passo, com o que entrou, saiu e os erros. */
export async function findWorkflowRun(
  userId: string,
  companyId: string,
  workflowId: string,
  runId: string,
  deps: WorkflowDeps,
) {
  const { canRun, company } = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'history',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const run = await deps.workflowRepository.findRun(runId);
  if (!run || run.workflowId !== workflowId)
    throw new NotFoundException('Execução não encontrada');
  const readOnly = company.status === 'inactive';
  return {
    id: run.id,
    workflowId: run.workflowId,
    status: run.status,
    trigger: run.trigger,
    triggerData: run.triggerData,
    triggeredBy: run.triggeredBy,
    graph: run.graph,
    pending: run.pending,
    error: run.error,
    waitUntil: run.waitUntil,
    parentRunId: run.parentRunId,
    result: run.result,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    steps: run.steps.map((step) => ({
      id: step.id,
      nodeId: step.nodeId,
      nodeName: step.nodeName,
      nodeType: step.nodeType,
      status: step.status,
      port: step.port,
      input: step.input,
      output: step.output,
      error: step.error,
      attempt: step.attempt,
      waitUntil: step.waitUntil,
      startedAt: step.startedAt,
      finishedAt: step.finishedAt,
    })),
    can: {
      retry:
        !readOnly && canRun && ['failed', 'cancelled'].includes(run.status),
      rerun:
        !readOnly && canRun && ['failed', 'cancelled'].includes(run.status),
      resume:
        !readOnly && canRun && run.status === 'waiting' && Boolean(run.waitUntil),
      cancel:
        !readOnly &&
        canRun &&
        ['queued', 'running', 'waiting'].includes(run.status),
    },
  };
}

import { BadRequestException } from '@nestjs/common';
import { assertQueueRoom } from './assertQueueRoom';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { buildRun } from './buildRun';
import { nodeProblems } from './parseGraph';
import { graphOf } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

/**
 * «Correr agora» (runner e `workflows.run`): uma execução em fila com o desenho de
 * agora, ligado ou não, e quem a pediu. O desenho tem de estar completo e a fila do
 * workflow ter lugar (429).
 */
export async function runWorkflowNow(
  userId: string,
  companyId: string,
  workflowId: string,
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
  const graph = graphOf(workflow);
  if (nodeProblems(graph).length)
    throw new BadRequestException(
      'O desenho tem passos por preencher — completa-os antes de correr',
    );
  await assertQueueRoom(workflowId, deps.workflowRepository);
  const run = await deps.workflowRepository.createRun(
    buildRun(workflow, graph, 'manual', { trigger: 'manual' }, userId),
  );
  return { id: run.id, status: run.status };
}

import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { RUN_DATA_MAX } from '../workflow.types';
import { assertQueueRoom } from './assertQueueRoom';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { buildRun } from './buildRun';
import { nodeProblems } from './parseGraph';
import { graphOf } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

/**
 * «Correr agora» (runner e `workflows.run`): uma execução em fila com o desenho de
 * agora, ligado ou não, e quem a pediu. Os dados (`data`, opcionais, até 20 000
 * caracteres em JSON) ficam nos passos em `{{trigger.data.x}}` e soltos (`{{x}}`). O
 * desenho tem de estar completo e a fila do workflow ter lugar (429).
 */
export async function runWorkflowNow(
  userId: string,
  companyId: string,
  workflowId: string,
  deps: WorkflowDeps,
  data?: Record<string, unknown>,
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
  if (data && JSON.stringify(data).length > RUN_DATA_MAX)
    throw new PayloadTooLargeException(
      `Os dados da execução passam de ${RUN_DATA_MAX} caracteres`,
    );
  await assertQueueRoom(workflowId, deps.workflowRepository);
  const run = await deps.workflowRepository.createRun(
    buildRun(
      workflow,
      graph,
      'manual',
      {
        trigger: 'manual',
        ...(data ? { data: data as Prisma.InputJsonObject } : {}),
      },
      userId,
    ),
  );
  return { id: run.id, status: run.status };
}

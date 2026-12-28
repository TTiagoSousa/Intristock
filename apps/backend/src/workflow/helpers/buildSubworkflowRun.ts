import { Prisma } from 'src/generated/prisma/client/client';
import { NewRun } from '../repositories/workflow-repository';
import { WorkflowGraph } from '../workflow.types';
import { buildRun } from './buildRun';
import { capJson } from './capJson';

/**
 * A execução de um subworkflow: o desenho de agora do workflow chamado, com os dados em
 * `data` (e soltos), quem o chamou (`callChain`, para o limite e para nunca se chamar a si
 * próprio) e, quando a de cima espera pelo resultado, a ligação a ela (`parentRunId`).
 */
export function buildSubworkflowRun(
  target: { id: string; companyId: string },
  graph: WorkflowGraph,
  parent: {
    runId: string;
    nodeId: string;
    workflowId: string;
    triggeredById: string | null;
  },
  input: Record<string, unknown>,
  callChain: string[],
  wait: boolean,
): NewRun {
  return {
    ...buildRun(
      target,
      graph,
      'subworkflow',
      capJson({
        trigger: 'subworkflow',
        data: input,
        callChain: [...callChain, parent.workflowId],
        parent: {
          runId: parent.runId,
          nodeId: parent.nodeId,
          workflowId: parent.workflowId,
        },
      }) as Prisma.InputJsonObject,
      parent.triggeredById,
    ),
    parentRunId: wait ? parent.runId : null,
  };
}

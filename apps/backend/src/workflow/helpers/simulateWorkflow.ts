import { PayloadTooLargeException } from '@nestjs/common';
import { SimulateWorkflowDto } from '../dto/workflow.dto';
import { NodeDeps } from '../nodes/nodeTypes';
import { RUN_DATA_MAX } from '../workflow.types';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { graphWarnings } from './graphWarnings';
import { parseGraph } from './parseGraph';
import { simulateGraph } from './simulateGraph';
import { WorkflowDeps } from './workflowDeps';

/**
 * Simula o desenho do editor (editor), ainda por guardar, sem gravar nada: cada passo com
 * o que saiu e a porta por onde seguiu (`simulateGraph`), com os avisos do desenho. Os
 * passos que leem fazem-no com as permissões de quem simula; os que escrevem não correm.
 */
export async function simulateWorkflow(
  userId: string,
  companyId: string,
  workflowId: string,
  dto: SimulateWorkflowDto,
  deps: WorkflowDeps,
  nodeDeps: NodeDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'edit',
    deps.companyRepository,
    deps.workflowRepository,
  );
  if (dto.data && JSON.stringify(dto.data).length > RUN_DATA_MAX)
    throw new PayloadTooLargeException(
      `Os dados da simulação passam de ${RUN_DATA_MAX} caracteres`,
    );
  const graph = parseGraph(dto.graph.nodes, dto.graph.edges);
  const steps = await simulateGraph(
    graph,
    {
      companyId,
      workflowId,
      actorId: userId,
      data: dto.data,
      stopAt: dto.nodeId,
    },
    nodeDeps,
  );
  return { steps, warnings: graphWarnings(graph) };
}

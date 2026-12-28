import { assertWorkflowsArea } from './assertWorkflowsArea';
import { WorkflowDeps } from './workflowDeps';

/**
 * A Agenda, como no MyHomeLab: o que vai correr a uma hora — os gatilhos de hora dos
 * workflows ligados (`nextRunAt`) e as execuções paradas num «Esperar» ou à espera da
 * próxima tentativa de um passo —, por ordem. Quem gere todos vê todos; os outros os
 * workflows de que são membros.
 */
export async function findWorkflowAgenda(
  userId: string,
  companyId: string,
  deps: WorkflowDeps,
) {
  const { grants } = await assertWorkflowsArea(
    userId,
    companyId,
    deps.companyRepository,
  );
  const all = grants.isOwner || grants.has('workflows.manage');
  const ids = all
    ? null
    : await deps.workflowRepository.findWorkflowIds(companyId, userId, false);
  const { workflows, waiting } = await deps.workflowRepository.findAgenda(
    companyId,
    ids,
  );
  const nodeTypes = (nodes: unknown) =>
    Array.isArray(nodes)
      ? nodes
          .map((node) => (node as { type?: unknown }).type)
          .filter((type): type is string => typeof type === 'string')
      : [];
  return [
    ...workflows.map((workflow) => ({
      kind: 'workflow' as const,
      id: workflow.id,
      workflowId: workflow.id,
      runId: null,
      name: workflow.name,
      software: workflow.software,
      project: workflow.project,
      at: workflow.nextRunAt!,
      detail: null as string | null,
      nodeTypes: nodeTypes(workflow.nodes),
    })),
    ...waiting.map((run) => ({
      kind:
        run.steps[0]?.status === 'failed'
          ? ('retry' as const)
          : ('wait' as const),
      id: run.id,
      workflowId: run.workflowId,
      runId: run.id,
      name: run.workflow.name,
      software: run.workflow.software,
      project: run.workflow.project,
      at: run.waitUntil!,
      detail: run.steps[0]?.nodeName ?? null,
      nodeTypes: [] as string[],
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

import { Prisma } from 'src/generated/prisma/client/client';
import { assertActionsAllowed } from './assertActionsAllowed';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { findWorkflowDetail } from './findWorkflowDetail';
import { initialTriggerState } from './initialTriggerState';
import { graphOf } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

/**
 * Liga ou desliga (editor). Ligar valida o desenho completo e o que os passos fazem
 * (quem liga tem de poder: ex. ser `member` do projeto) e o gatilho começa de agora —
 * nada de entradas antigas na coluna. Os dois sobem o `triggerVersion`: uma volta que já
 * ia a meio deixa de poder gravar.
 */
export async function setWorkflowEnabled(
  userId: string,
  companyId: string,
  workflowId: string,
  enabled: boolean,
  deps: WorkflowDeps,
) {
  const { workflow } = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'edit',
    deps.companyRepository,
    deps.workflowRepository,
  );
  if (workflow.enabled !== enabled) {
    const graph = graphOf(workflow);
    if (enabled)
      await assertActionsAllowed(
        userId,
        companyId,
        graph,
        true,
        deps,
        undefined,
        workflowId,
      );
    const data: Prisma.CompanyWorkflowUncheckedUpdateInput = {
      enabled,
      triggerVersion: { increment: 1 },
      // Um horário calcula a próxima volta a partir de agora (nada das que passaram)
      nextRunAt: null,
      ...(enabled ? { triggerState: initialTriggerState(graph) } : {}),
    };
    await deps.workflowRepository.updateWorkflow(workflowId, data);
  }
  return findWorkflowDetail(userId, companyId, workflowId, deps);
}

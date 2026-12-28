import { NotFoundException } from '@nestjs/common';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { graphWarnings } from './graphWarnings';
import { graphOf, workflowDetailView } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

/**
 * Um workflow com o desenho, os membros e o que podes fazer nele, os avisos do desenho
 * (`warnings`: passos sem caminho, fichas de passos que não vêm antes…) e a próxima volta
 * de um gatilho com horário (`nextRunAt`).
 */
export async function findWorkflowDetail(
  userId: string,
  companyId: string,
  workflowId: string,
  deps: WorkflowDeps,
) {
  const access = await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'view',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const row = await deps.workflowRepository.findWorkflowDetail(workflowId);
  if (!row) throw new NotFoundException('Workflow não encontrado');
  return {
    ...workflowDetailView(
      row,
      access.role,
      access.canRun,
      access.company.status === 'inactive',
    ),
    warnings: graphWarnings(graphOf(row)),
    nextRunAt: row.enabled ? row.nextRunAt : null,
  };
}

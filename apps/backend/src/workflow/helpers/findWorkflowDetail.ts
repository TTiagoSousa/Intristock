import { NotFoundException } from '@nestjs/common';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { workflowDetailView } from './workflowView';
import { WorkflowDeps } from './workflowDeps';

/** Um workflow com o desenho, os membros e o que podes fazer nele. */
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
  return workflowDetailView(
    row,
    access.role,
    access.canRun,
    access.company.status === 'inactive',
  );
}

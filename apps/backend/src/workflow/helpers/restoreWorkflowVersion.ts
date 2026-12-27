import { NotFoundException } from '@nestjs/common';
import { UpdateWorkflowDto } from '../dto/workflow.dto';
import { assertWorkflowAccess } from './assertWorkflowAccess';
import { readSettings } from './readSettings';
import { updateWorkflow } from './updateWorkflow';
import { WorkflowDeps } from './workflowDeps';

/**
 * Volta a uma versão (editor): o desenho e as definições dela guardam-se como uma
 * versão nova, com as mesmas validações de guardar.
 */
export async function restoreWorkflowVersion(
  userId: string,
  companyId: string,
  workflowId: string,
  versionId: string,
  deps: WorkflowDeps,
) {
  await assertWorkflowAccess(
    userId,
    companyId,
    workflowId,
    'edit',
    deps.companyRepository,
    deps.workflowRepository,
  );
  const version = await deps.workflowRepository.findVersion(versionId);
  if (!version || version.workflowId !== workflowId)
    throw new NotFoundException('Versão não encontrada');
  const settings = readSettings(version.settings);
  const dto: UpdateWorkflowDto = {
    nodes: Array.isArray(version.nodes) ? version.nodes : [],
    edges: Array.isArray(version.edges) ? version.edges : [],
    settings,
  };
  return updateWorkflow(userId, companyId, workflowId, dto, deps);
}

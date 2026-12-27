import { BadRequestException } from '@nestjs/common';
import { CreateWorkflowDto } from '../dto/workflow.dto';
import { isTriggerType } from '../nodes/nodeRegistry';
import { assertCompanyLinks } from './assertCompanyLinks';
import { assertWorkflowsArea } from './assertWorkflowsArea';
import { WorkflowDeps } from './workflowDeps';

/**
 * Um workflow novo (`workflows.create`), desligado e só com o gatilho; quem o cria fica
 * owner e a primeira versão fica guardada.
 */
export async function createWorkflow(
  userId: string,
  companyId: string,
  dto: CreateWorkflowDto,
  deps: WorkflowDeps,
) {
  await assertWorkflowsArea(
    userId,
    companyId,
    deps.companyRepository,
    'workflows.create',
  );
  const trigger = dto.trigger ?? 'trigger.manual';
  if (!isTriggerType(trigger))
    throw new BadRequestException('Esse gatilho não existe');
  await assertCompanyLinks(companyId, dto, deps.workflowRepository);

  const nodes = [
    {
      id: 'trigger',
      type: trigger,
      name: 'Gatilho',
      config: {},
      x: 80,
      y: 160,
    },
  ];
  const workflow = await deps.workflowRepository.createWorkflow({
    companyId,
    name: dto.name.trim(),
    description: dto.description?.trim() ?? '',
    softwareId: dto.softwareId ?? null,
    projectId: dto.projectId ?? null,
    nodes,
    edges: [],
    settings: {},
    createdById: userId,
  });
  return { id: workflow.id };
}

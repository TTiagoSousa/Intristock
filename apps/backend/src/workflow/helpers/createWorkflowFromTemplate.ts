import { NotFoundException } from '@nestjs/common';
import { TemplateWorkflowDto } from '../dto/workflow.dto';
import { importWorkflow } from './importWorkflow';
import { WORKFLOW_TEMPLATES } from './workflowTemplates';
import { WorkflowDeps } from './workflowDeps';

/** Os modelos que há (a chave e os tipos dos passos, para os ícones). */
export function listWorkflowTemplates() {
  return WORKFLOW_TEMPLATES.map((template) => ({
    key: template.key,
    nodeTypes: template.nodes.map((node) => node.type),
  }));
}

/**
 * Um workflow a partir de um modelo (`workflows.create`), como no MyHomeLab: o desenho
 * do modelo entra como um importado — valida-se, fica desligado e de quem o cria.
 */
export function createWorkflowFromTemplate(
  userId: string,
  companyId: string,
  key: string,
  dto: TemplateWorkflowDto,
  deps: WorkflowDeps,
) {
  const template = WORKFLOW_TEMPLATES.find((item) => item.key === key);
  if (!template) throw new NotFoundException('Modelo não encontrado');
  return importWorkflow(
    userId,
    companyId,
    {
      name: dto.name,
      description: dto.description,
      graph: structuredClone({ nodes: template.nodes, edges: template.edges }),
    },
    deps,
  );
}

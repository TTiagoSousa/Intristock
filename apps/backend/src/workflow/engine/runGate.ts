import { assertProjectAccess } from 'src/company-project/helpers/assertProjectAccess';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { nodeDefinition } from '../nodes/nodeRegistry';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { readNodeAuthors } from '../helpers/nodeAuthors';
import { WorkflowNode } from '../workflow.types';

/**
 * O que se vê outra vez ao correr (o desenho só se validou ao guardar): a empresa, os
 * módulos e se quem guardou cada passo ainda o pode fazer.
 */
export interface RunGate {
  /** Porque é que as execuções desta empresa não podem correr (null: podem). */
  companyBlock(companyId: string, modules?: string[]): Promise<string | null>;
  /** Porque é que quem guardou este passo já não o pode fazer (null: pode). */
  authorBlock(
    run: { companyId: string; workflowId: string },
    node: WorkflowNode,
  ): Promise<string | null>;
}

const MODULE_LABEL: Record<string, string> = {
  workflows: 'Workflows',
  projects: 'Projetos',
};

/** Os módulos que um passo precisa ligados, além do `workflows`. */
export function modulesOfNode(node: WorkflowNode): string[] {
  return nodeDefinition(node.type)?.category === 'project' ? ['projects'] : [];
}

export function createRunGate(
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
  workflowRepository: PrismaWorkflowRepository,
): RunGate {
  return {
    async companyBlock(companyId, modules = []) {
      const company = await companyRepository.findById(companyId);
      if (!company) return 'A empresa já não existe';
      if (company.status !== 'active')
        return `A empresa "${company.name}" está desativada — a execução foi cancelada`;
      for (const name of ['workflows', ...modules])
        if (!(await companyRepository.isModuleActive(companyId, name)))
          return `O módulo ${MODULE_LABEL[name] ?? name} está desligado nesta empresa — a execução foi cancelada`;
      return null;
    },

    async authorBlock(run, node) {
      const definition = nodeDefinition(node.type);
      if (!definition || definition.category === 'trigger') return null;
      const workflow = await workflowRepository.findWorkflow(run.workflowId);
      if (!workflow) return 'O workflow já não existe';
      const author =
        readNodeAuthors(workflow.settings)[node.id] ??
        (await workflowRepository.findLatestVersionAuthor(workflow.id)) ??
        workflow.createdById;
      const company = await companyRepository.findById(run.companyId);
      if (!company) return 'A empresa já não existe';
      if (company.createdById !== author) {
        const member = await companyRepository.findMember(company.id, author);
        if (!member || member.status !== 'active')
          return 'Quem guardou este passo já não está na empresa — alguém com acesso tem de o guardar outra vez';
      }
      const projectId = node.config.projectId;
      if (definition.category === 'project' && typeof projectId === 'string')
        try {
          await assertProjectAccess(
            author,
            run.companyId,
            projectId,
            'edit',
            companyRepository,
            projectRepository,
          );
        } catch (error) {
          return `Quem guardou este passo já não pode mexer no projeto (${(error as Error).message}) — alguém com acesso tem de o guardar outra vez`;
        }
      return null;
    },
  };
}

import { assertProjectAccess } from 'src/company-project/helpers/assertProjectAccess';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { isCompanyPermission } from 'src/company/permissions/companyPermissions';
import { nodeDefinition } from '../nodes/nodeRegistry';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { companyPermissionsOf } from '../helpers/companyPermissionsOf';
import { readNodeAuthors } from '../helpers/nodeAuthors';
import { WorkflowNode } from '../workflow.types';

/**
 * O que se vê outra vez ao correr (o desenho só se validou ao guardar): a empresa, os
 * módulos e se quem guardou cada passo ainda o pode fazer.
 */
export interface RunGate {
  /** Porque é que as execuções desta empresa não podem correr (null: podem). */
  companyBlock(companyId: string, modules?: string[]): Promise<string | null>;
  /** Quem guardou o passo como está (com essa conta o passo lê e escreve). */
  authorOf?(
    run: { companyId: string; workflowId: string },
    node: WorkflowNode,
  ): Promise<string | null>;
  /** Porque é que quem guardou este passo já não o pode fazer (null: pode). */
  authorBlock(
    run: { companyId: string; workflowId: string },
    node: WorkflowNode,
  ): Promise<string | null>;
}

const MODULE_LABEL: Record<string, string> = {
  workflows: 'Workflows',
  projects: 'Projetos',
  software: 'Software',
};

/** Os módulos que um passo precisa ligados, além do `workflows`. */
export function modulesOfNode(node: WorkflowNode): string[] {
  const definition = nodeDefinition(node.type);
  const modules = new Set(definition?.modules ?? []);
  if (definition?.category === 'projects') modules.add('projects');
  return [...modules];
}

export function createRunGate(
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
  workflowRepository: PrismaWorkflowRepository,
): RunGate {
  const authorOf: RunGate['authorOf'] = async (run, node) => {
    const workflow = await workflowRepository.findWorkflow(run.workflowId);
    if (!workflow) return null;
    return (
      readNodeAuthors(workflow.settings)[node.id] ??
      (await workflowRepository.findLatestVersionAuthor(workflow.id)) ??
      workflow.createdById
    );
  };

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

    authorOf,

    async authorBlock(run, node) {
      const definition = nodeDefinition(node.type);
      if (!definition || definition.category === 'trigger') return null;
      const author = await authorOf(run, node);
      if (!author) return 'O workflow já não existe';
      const company = await companyRepository.findById(run.companyId);
      if (!company) return 'A empresa já não existe';
      if (company.createdById !== author) {
        const member = await companyRepository.findMember(company.id, author);
        if (!member || member.status !== 'active')
          return 'Quem guardou este passo já não está na empresa — alguém com acesso tem de o guardar outra vez';
      }
      const needed = (definition.permissions ?? []).filter(isCompanyPermission);
      if (needed.length) {
        const grants = await companyPermissionsOf(
          author,
          company,
          companyRepository,
        );
        if (!needed.some((permission) => grants.has(permission)))
          return `Quem guardou este passo já não tem a permissão ${needed.join(' ou ')} — alguém com ela tem de o guardar outra vez`;
      }
      const projectId = node.config.projectId;
      if (definition.category === 'projects' && typeof projectId === 'string')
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

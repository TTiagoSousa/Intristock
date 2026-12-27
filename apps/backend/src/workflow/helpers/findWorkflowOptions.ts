import { assertWorkflowsArea } from './assertWorkflowsArea';
import { WorkflowDeps } from './workflowDeps';

/**
 * O que o editor escolhe: os repositórios do GitHub da empresa (vigiados ou não), os
 * projetos que podes usar (o dono todos; os outros os de que são membros) com as
 * colunas, o software e as contas que podem entrar nos workflows.
 */
export async function findWorkflowOptions(
  userId: string,
  companyId: string,
  deps: WorkflowDeps,
) {
  const { company, grants } = await assertWorkflowsArea(
    userId,
    companyId,
    deps.companyRepository,
  );
  const [repositories, projects, software, users, projectsOn, softwareOn] =
    await Promise.all([
      deps.workflowRepository.findRepositoryOptions(companyId),
      deps.workflowRepository.findProjectOptions(
        companyId,
        grants.isOwner ? null : userId,
      ),
      deps.workflowRepository.findSoftwareOptions(companyId),
      deps.workflowRepository.findCompanyUsers(companyId, company.createdById),
      deps.companyRepository.isModuleActive(companyId, 'projects'),
      deps.companyRepository.isModuleActive(companyId, 'software'),
    ]);
  return {
    repositories: softwareOn
      ? repositories.map((repository) => ({
          id: repository.id,
          fullName: repository.fullName,
          softwareId: repository.softwareId,
          watched: repository.watched && !repository.connection.paused,
          pollMinutes: repository.connection.pollMinutes,
        }))
      : [],
    projects: projectsOn ? projects : [],
    software: softwareOn ? software : [],
    users,
    ownerId: company.createdById,
  };
}

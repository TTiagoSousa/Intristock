import { assertWorkflowsArea } from './assertWorkflowsArea';
import { WorkflowDeps } from './workflowDeps';
import { triggerOf } from './parseGraph';
import { WorkflowNode } from '../workflow.types';

/**
 * O que o editor escolhe: os repositórios do GitHub da empresa (vigiados ou não; em
 * `githubRepos` os dos passos do GitHub, com se a chave escreve nas issues), os projetos
 * que podes usar (o dono todos; os outros os de que são membros) com as colunas, o
 * software, as contas que podem entrar nos workflows, os outros workflows da empresa
 * (`workflows`, com o gatilho, para o subworkflow e o «Quando outro falha») e os membros
 * ativos (`members`, para os avisos).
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
  const [
    repositories,
    projects,
    software,
    users,
    projectsOn,
    softwareOn,
    workflows,
    members,
  ] = await Promise.all([
      deps.workflowRepository.findRepositoryOptions(companyId),
      deps.workflowRepository.findProjectOptions(
        companyId,
        grants.isOwner ? null : userId,
      ),
      deps.workflowRepository.findSoftwareOptions(companyId),
      deps.workflowRepository.findCompanyUsers(companyId, company.createdById),
      deps.companyRepository.isModuleActive(companyId, 'projects'),
      deps.companyRepository.isModuleActive(companyId, 'software'),
      deps.workflowRepository.findWorkflowOptions(companyId),
      deps.workflowRepository.findMemberOptions(companyId),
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
    githubRepos: softwareOn
      ? repositories.map((repository) => ({
          id: repository.id,
          fullName: repository.fullName,
          canWrite:
            repository.connection.canWriteIssues && !repository.connection.paused,
        }))
      : [],
    workflows: workflows.map((workflow) => ({
      id: workflow.id,
      name: workflow.name,
      enabled: workflow.enabled,
      trigger:
        triggerOf({
          nodes: Array.isArray(workflow.nodes)
            ? (workflow.nodes as unknown as WorkflowNode[])
            : [],
          edges: [],
        })?.type ?? null,
    })),
    members: members.map((member) => ({
      id: member.id,
      name: member.name || member.user?.fullName || member.user?.email || '',
      hasAccount: Boolean(member.userId),
    })),
  };
}

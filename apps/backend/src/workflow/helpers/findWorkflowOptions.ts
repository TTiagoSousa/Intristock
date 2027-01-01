import { assertWorkflowsArea } from './assertWorkflowsArea';
import { WorkflowDeps } from './workflowDeps';
import { triggerOf } from './parseGraph';
import { WorkflowNode } from '../workflow.types';

/**
 * O que o editor escolhe: os projetos que podes usar (o dono todos; os outros os de que são membros) com as colunas, o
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
    projects,
    software,
    users,
    projectsOn,
    softwareOn,
    workflows,
    members,
    googleAccounts,
  ] = await Promise.all([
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
      deps.workflowRepository.findGoogleAccountOptions(companyId),
    ]);
  return {
    projects: projectsOn ? projects : [],
    software: softwareOn ? software : [],
    users,
    ownerId: company.createdById,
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
    // As contas Google das Apps ligadas, para os passos do Gmail, do Drive e do Tasks
    googleAccounts,
    members: members.map((member) => ({
      id: member.id,
      name: member.name || member.user?.fullName || member.user?.email || '',
      hasAccount: Boolean(member.userId),
    })),
  };
}

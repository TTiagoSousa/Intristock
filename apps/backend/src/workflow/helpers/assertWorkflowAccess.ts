import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Company, CompanyWorkflow } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { WorkflowRole } from '../workflow.types';
import { CompanyGrants } from './companyPermissionsOf';
import { assertWorkflowsArea } from './assertWorkflowsArea';
import {
  resolveWorkflowRole,
  WorkflowNeed,
  workflowRoleAllows,
} from './workflowRoles';

export interface WorkflowAccess {
  company: Company;
  workflow: CompanyWorkflow;
  role: WorkflowRole;
  grants: CompanyGrants;
  /** Pode correr à mão: o papel runner e o `workflows.run` da empresa. */
  canRun: boolean;
}

const REFUSED: Record<WorkflowNeed, string> = {
  view: 'Não estás neste workflow',
  history: 'O teu papel neste workflow só deixa ver o desenho',
  run: 'O teu papel neste workflow não deixa corrê-lo',
  edit: 'Só os editores do workflow é que podem mudar isto',
  owner: 'Só os owners do workflow é que podem fazer isto',
};

/**
 * A verificação das rotas dentro de um workflow: a empresa (módulo e permissão), o
 * workflow dela e o papel de quem pede (o dono da empresa e o `workflows.manage` contam
 * como owner). Correr à mão pede também o `workflows.run` da empresa; numa empresa
 * desativada só se lê.
 */
export async function assertWorkflowAccess(
  userId: string,
  companyId: string,
  workflowId: string,
  need: WorkflowNeed,
  companyRepository: PrismaCompanyRepository,
  workflowRepository: PrismaWorkflowRepository,
): Promise<WorkflowAccess> {
  const { company, grants } = await assertWorkflowsArea(
    userId,
    companyId,
    companyRepository,
  );
  const workflow = await workflowRepository.findWorkflow(workflowId);
  if (!workflow || workflow.companyId !== companyId)
    throw new NotFoundException('Workflow não encontrado');

  const manages = grants.has('workflows.manage');
  const membership =
    grants.isOwner || manages
      ? null
      : await workflowRepository.findMembership(workflowId, userId);
  const role = resolveWorkflowRole(grants.isOwner, manages, membership?.role);
  // Quem não está no workflow não sabe que ele existe
  if (!role) throw new NotFoundException('Workflow não encontrado');
  if (!workflowRoleAllows(role, need))
    throw new ForbiddenException(REFUSED[need]);

  const canRun = workflowRoleAllows(role, 'run') && grants.has('workflows.run');
  if (need === 'run' && !canRun)
    throw new ForbiddenException(
      `O teu cargo em "${company.name}" não te deixa correr workflows — fala com quem gere os cargos`,
    );
  if (need !== 'view' && need !== 'history' && company.status === 'inactive')
    throw new BadRequestException(
      `A empresa "${company.name}" está desativada — reativa-a nas definições`,
    );

  return { company, workflow, role, grants, canRun };
}

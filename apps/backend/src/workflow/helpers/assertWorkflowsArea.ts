import { Company } from 'src/generated/prisma/client/client';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { CompanyPermission } from 'src/company/permissions/companyPermissions';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { CompanyGrants, companyPermissionsOf } from './companyPermissionsOf';

const NOT_YOURS = 'Não podes ver os workflows de uma empresa que não é tua';

/**
 * A entrada de todas as rotas dos workflows: a empresa, o módulo `workflows` ligado e
 * uma das permissões (por omissão ver ou gerir). Devolve também as permissões de quem
 * pede, para os papéis dentro de cada workflow.
 */
export async function assertWorkflowsArea(
  userId: string,
  companyId: string,
  companyRepository: PrismaCompanyRepository,
  permission: CompanyPermission | CompanyPermission[] = [
    'workflows.view',
    'workflows.manage',
  ],
): Promise<{ company: Company; grants: CompanyGrants }> {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    { notYours: NOT_YOURS, permission, module: 'workflows' },
  );
  const grants = await companyPermissionsOf(userId, company, companyRepository);
  return { company, grants };
}

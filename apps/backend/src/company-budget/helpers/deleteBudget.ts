import { NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyBudgetRepository } from '../repositories/prisma/prisma-company-budget-repository';

export async function deleteBudget(
  userId: string,
  companyId: string,
  budgetId: string,
  repository: PrismaCompanyBudgetRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes mexer nos orçamentos de uma empresa que não é tua',
    permission: 'budgets.manage',
  });
  const current = await repository.findById(companyId, budgetId);
  if (!current) throw new NotFoundException('Orçamento não encontrado');
  await repository.delete(budgetId, {
    companyId,
    userId,
    entity: 'budget',
    action: 'delete',
    label: current.name,
  });
}

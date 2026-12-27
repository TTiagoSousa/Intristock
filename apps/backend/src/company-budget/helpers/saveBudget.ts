import { NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyBudgetRepository } from '../repositories/prisma/prisma-company-budget-repository';
import { CreateBudgetDto } from '../dto/create-budget.dto';
import { UpdateBudgetDto } from '../dto/update-budget.dto';
import { BudgetData } from '../repositories/company-budget-repository';
import { resolveBudgetData } from './resolveBudgetData';

/** Cria (sem `budgetId`) ou edita um orçamento. */
export async function saveBudget(
  userId: string,
  companyId: string,
  budgetId: string | null,
  dto: CreateBudgetDto | UpdateBudgetDto,
  repository: PrismaCompanyBudgetRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes mexer nos orçamentos de uma empresa que não é tua',
    permission: 'budgets.manage',
  });
  const current = budgetId
    ? await repository.findById(companyId, budgetId)
    : null;
  if (budgetId && !current)
    throw new NotFoundException('Orçamento não encontrado');

  const merged: BudgetData = {
    name: dto.name ?? current?.name ?? '',
    paymentType: dto.paymentType ?? current?.paymentType ?? 'pay',
    periodStart: dto.periodStart
      ? new Date(dto.periodStart)
      : current!.periodStart,
    periodEnd: dto.periodEnd ? new Date(dto.periodEnd) : current!.periodEnd,
    scope: dto.scope ?? current?.scope ?? 'all',
    supplierId:
      dto.supplierId === undefined
        ? (current?.supplierId ?? null)
        : dto.supplierId,
    supplierGroupId:
      dto.supplierGroupId === undefined
        ? (current?.supplierGroupId ?? null)
        : dto.supplierGroupId,
    softwareId:
      dto.softwareId === undefined
        ? (current?.softwareId ?? null)
        : dto.softwareId,
    amount: dto.amount ?? Number(current!.amount),
  };
  const data = await resolveBudgetData(companyId, merged, repository);
  const audit = {
    companyId,
    userId,
    entity: 'budget',
    action: current ? 'update' : 'create',
    label: data.name,
  } as const;
  const row = current
    ? await repository.update(current.id, data, audit)
    : await repository.create(companyId, userId, data, audit);
  return { ...row, amount: Number(row.amount) };
}

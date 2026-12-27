import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyBudgetRepository } from '../repositories/prisma/prisma-company-budget-repository';
import { BudgetData } from '../repositories/company-budget-repository';

/**
 * Confere um orçamento antes de gravar: o fim não é antes do início, e o âmbito leva só o que
 * é dele (um fornecedor, um grupo ou um software desta empresa; `all` nenhum).
 */
export async function resolveBudgetData(
  companyId: string,
  data: BudgetData,
  repository: PrismaCompanyBudgetRepository,
) {
  if (!data.name.trim()) throw new BadRequestException('O nome é obrigatório');
  if (data.periodEnd < data.periodStart)
    throw new BadRequestException('O fim não pode ser antes do início');

  const scoped = {
    supplier: data.supplierId,
    supplier_group: data.supplierGroupId,
    software: data.softwareId,
  } as const;
  const resolved: BudgetData = {
    ...data,
    name: data.name.trim(),
    supplierId: null,
    supplierGroupId: null,
    softwareId: null,
  };

  if (data.scope !== 'all') {
    const kind = data.scope as keyof typeof scoped;
    const id = scoped[kind];
    if (!id)
      throw new BadRequestException(
        'Escolhe a que é que o orçamento se aplica',
      );
    if (!(await repository.scopeBelongs(companyId, kind, id))) {
      throw new BadRequestException(
        'O que o orçamento aponta não pertence a esta empresa',
      );
    }
    if (kind === 'supplier') resolved.supplierId = id;
    if (kind === 'supplier_group') resolved.supplierGroupId = id;
    if (kind === 'software') resolved.softwareId = id;
  }
  return resolved;
}

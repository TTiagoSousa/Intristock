import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import { assertProductionAccess } from './assertProductionAccess';

/** As produções às páginas, com o estado e a peça. */
export async function findProductions(
  userId: string,
  companyId: string,
  pagination: { skip: number; take: number },
  filters: { status?: string; itemId?: string },
  productionRepository: PrismaCompanyProductionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertProductionAccess(
    userId,
    companyId,
    companyRepository,
    'production.view',
  );
  const page = await productionRepository.findPage(
    companyId,
    pagination,
    filters,
  );
  return {
    total: page.total,
    items: page.items.map(({ _count, ...production }) => ({
      ...production,
      inputsCount: _count.inputs,
      machinesCount: _count.usage,
    })),
  };
}

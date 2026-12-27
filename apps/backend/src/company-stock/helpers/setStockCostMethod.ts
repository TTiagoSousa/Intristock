import { PrismaCompanyStockRepository } from '../repositories/prisma/prisma-company-stock-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { assertCompanyOwnership } from './assertStockInput';
import { StockCostMethod } from './stockOutflowUnitCost';
import { findStockCostMethod } from './findStockCostMethod';

/**
 * Troca o método de custeio do stock (`settings.edit`). Revaloriza o stock em mão
 * (o saldo passa a contar-se pelo novo), mas o custo das vendas e das produções já
 * gravadas fica como estava: está congelado nos movimentos e nas produções.
 */
export async function setStockCostMethod(
  userId: string,
  companyId: string,
  method: StockCostMethod,
  stockRepository: PrismaCompanyStockRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyOwnership(
    userId,
    companyId,
    companyRepository,
    'settings.edit',
  );
  await stockRepository.setCostMethod(companyId, method, userId);

  return findStockCostMethod(
    userId,
    companyId,
    stockRepository,
    companyRepository,
  );
}

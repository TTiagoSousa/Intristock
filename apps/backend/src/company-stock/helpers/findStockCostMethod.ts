import { PrismaCompanyStockRepository } from '../repositories/prisma/prisma-company-stock-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { assertCompanyOwnership } from './assertStockInput';
import { toStockCostMethod } from './stockOutflowUnitCost';

// Quantos itens a pré-visualização mostra (os que mais mudam de valor)
const PREVIEW_ITEMS = 20;

/**
 * O método de custeio da empresa e o valor do stock de hoje pelos dois métodos,
 * com os itens que mais mudam — o que se vê antes de trocar.
 */
export async function findStockCostMethod(
  userId: string,
  companyId: string,
  stockRepository: PrismaCompanyStockRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertCompanyOwnership(
    userId,
    companyId,
    companyRepository,
    ['stock.view', 'settings.edit'],
  );
  const preview = await stockRepository.findCostMethodPreview(
    companyId,
    PREVIEW_ITEMS,
  );

  return { method: toStockCostMethod(company.stockCostMethod), ...preview };
}

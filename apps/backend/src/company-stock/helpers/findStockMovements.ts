import { PrismaCompanyStockRepository } from '../repositories/prisma/prisma-company-stock-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { assertCompanyOwnership } from './assertStockInput';
import { toStockCostMethod } from './stockOutflowUnitCost';

export async function findStockMovements(
  userId: string,
  companyId: string,
  stockRepository: PrismaCompanyStockRepository,
  companyRepository: PrismaCompanyRepository,
  pagination: { skip: number; take: number },
  itemId?: string,
) {
  await assertCompanyOwnership(userId, companyId, companyRepository, 'stock.view');

  return stockRepository.findPageByCompanyId(companyId, pagination, itemId);
}

export async function findStockBalance(
  userId: string,
  companyId: string,
  stockRepository: PrismaCompanyStockRepository,
  companyRepository: PrismaCompanyRepository,
  pagination: { skip: number; take: number },
  // O saldo a um dia (YYYY-MM-DD, inclusive); sem ele, o de hoje com tudo
  asOf?: string,
) {
  const company = await assertCompanyOwnership(userId, companyId, companyRepository, 'stock.view');
  const costMethod = toStockCostMethod(company.stockCostMethod);

  // O saldo de um item é a série toda dos movimentos dele, mas soma-se na base:
  // uma linha por item, já paginada, e o valor de tudo o que está em mão (não o
  // das dez linhas à vista), sem trazer os movimentos para aqui.
  const page = await stockRepository.findBalancePage(
    companyId,
    pagination,
    asOf,
    costMethod,
  );

  // O custo por unidade e o valor vêm pelo método da empresa (o médio ponderado
  // móvel ou o FIFO); os dos dois métodos ficam de fora da resposta
  return {
    items: page.items.map((row) => ({
      itemId: row.itemId,
      itemName: row.itemName,
      stockUnit: row.stockUnit,
      quantity: Number(row.quantity.toFixed(3)),
      averageUnitCost: Number(row.averageUnitCost.toFixed(4)),
      totalValue: Number(row.value.toFixed(2)),
      movements: row.movements,
      lastMovementAt: row.lastMovementAt,
    })),
    total: page.total,
    totalValue: page.totalValue,
    costMethod,
    asOf: asOf ?? null,
  };
}

import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { toStockCostMethod } from 'src/company-stock/helpers/stockOutflowUnitCost';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import { assertProductionAccess } from './assertProductionAccess';
import { describeProduction } from './describeProduction';
import { loadProductionInCompany } from './loadProductionInCompany';
import { planProduction } from './planProduction';

/** Uma produção com a decomposição do custo (num rascunho, a estimativa de agora). */
export async function findProduction(
  userId: string,
  companyId: string,
  productionId: string,
  productionRepository: PrismaCompanyProductionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertProductionAccess(
    userId,
    companyId,
    companyRepository,
    'production.view',
  );
  const production = await loadProductionInCompany(
    companyId,
    productionId,
    productionRepository,
  );
  const method = toStockCostMethod(company.stockCostMethod);

  const plan =
    production.status === 'draft'
      ? planProduction(
          production,
          await productionRepository.findItemMovements(companyId, [
            production.outputItemId,
            ...production.inputs.map((input) => input.itemId),
          ]),
          method,
        )
      : null;

  return { ...describeProduction(production, plan), costMethod: method };
}

import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { assertEnoughStock } from 'src/company-stock/helpers/assertStockInput';
import { toStockCostMethod } from 'src/company-stock/helpers/stockOutflowUnitCost';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import { assertProductionAccess } from './assertProductionAccess';
import { loadProductionInCompany } from './loadProductionInCompany';
import { planProduction } from './planProduction';

/**
 * Conclui um rascunho, numa transação com o stock trancado: as matérias-primas
 * saem (recusa se faltar no dia ou deixar a descoberto uma saída de depois), ao
 * custo do dia pelo método da empresa, e a peça entra ao custo da produção —
 * (matérias-primas + horas de máquina × custo por hora + mão de obra) ÷ peças. O
 * custo total e o unitário ficam congelados.
 */
export async function completeProduction(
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
    'production.create',
  );
  await loadProductionInCompany(companyId, productionId, productionRepository);
  const method = toStockCostMethod(company.stockCostMethod);

  const completed = await productionRepository.complete(
    productionId,
    { companyId, userId },
    (production, movements) => {
      const plan = planProduction(production, movements, method);
      const short = plan.shortfalls[0];
      if (short)
        assertEnoughStock(
          short.itemName,
          short.stockUnit,
          short.available,
          short.requested,
        );
      if (plan.missingRates.length > 0) {
        throw new BadRequestException(
          `Sem custo por hora: ${plan.missingRates.join(', ')} — indica a vida útil em horas no ativo`,
        );
      }
      if (plan.cost.totalCost <= 0 && plan.inputs.length === 0) {
        throw new BadRequestException(
          'A produção não gasta nada — junta matérias-primas, horas de máquina ou mão de obra',
        );
      }
      return {
        outs: plan.inputs.map((input) => ({
          itemId: input.itemId,
          quantity: input.quantity,
          unitCost: input.unitCost,
        })),
        totalCost: plan.cost.totalCost,
        unitCost: plan.cost.unitCost,
      };
    },
  );

  return {
    id: completed.id,
    status: completed.status,
    totalCost: completed.totalCost,
    unitCost: completed.unitCost,
  };
}

import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { findStockShortfall } from 'src/company-stock/helpers/findStockShortfall';
import { formatStockDay } from 'src/company-stock/helpers/formatStockDay';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import { assertProductionAccess } from './assertProductionAccess';
import { loadProductionInCompany } from './loadProductionInCompany';

/**
 * Cancela (`cancel`, uma concluída) ou apaga (`delete`, qualquer uma) uma
 * produção. Numa concluída os movimentos dela saem, com o stock trancado: se a
 * peça que ela fez já foi gasta (o stock dela ficava negativo nalgum ponto desde
 * esse dia), recusa.
 */
export async function undoProduction(
  userId: string,
  companyId: string,
  productionId: string,
  mode: 'cancel' | 'delete',
  productionRepository: PrismaCompanyProductionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertProductionAccess(
    userId,
    companyId,
    companyRepository,
    'production.delete',
  );
  await loadProductionInCompany(companyId, productionId, productionRepository);

  await productionRepository.undo(
    productionId,
    mode,
    { companyId, userId },
    (production, movements) => {
      const made = movements.find(
        (row) => row.productionId === production.id && row.type === 'in',
      );
      if (!made) return;
      const without = movements.filter(
        (row) =>
          row.itemId === production.outputItemId &&
          row.productionId !== production.id,
      );
      const shortfall = findStockShortfall(without, made);
      if (!shortfall) return;
      const unit = production.outputItem.stockUnit
        ? ` ${production.outputItem.stockUnit}`
        : '';
      throw new BadRequestException(
        `Sem esta produção, "${production.outputItem.name}" ficava a ${shortfall.quantity}${unit} a ${formatStockDay(shortfall.occurredAt)} — o que ela fez já foi gasto`,
      );
    },
  );
}

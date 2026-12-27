import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyStockRepository } from '../repositories/prisma/prisma-company-stock-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { assertCompanyOwnership } from './assertStockInput';
import { findStockShortfall } from './findStockShortfall';
import { formatStockDay } from './formatStockDay';
import { stockMovementAuditFields } from './stockMovementAuditFields';

export async function deleteStockMovement(
  userId: string,
  companyId: string,
  movementId: string,
  stockRepository: PrismaCompanyStockRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyOwnership(userId, companyId, companyRepository, 'stock.delete');

  const movement = await stockRepository.findById(movementId);

  if (!movement || movement.companyId !== companyId) {
    throw new NotFoundException('Movimento não encontrado');
  }

  // O fecho de períodos: um movimento de um período fechado não se apaga
  await companyRepository.assertPeriodOpen(companyId, [movement.occurredAt]);

  // Um movimento que veio de uma compra é reflexo dela: apagá-lo à mão deixava
  // o stock a dizer uma coisa e o pagamento outra. Apaga-se o pagamento.
  if (movement.sourceType !== 'manual') {
    throw new BadRequestException(
      'Este movimento foi gerado por um pagamento — apaga o pagamento para o remover',
    );
  }

  // Apagar uma entrada tira quantidade a quem já a gastou. Se o que sobra não
  // chega para as saídas registadas — em qualquer ponto desde o dia dela, não só
  // no fim —, o saldo ficava negativo, e o negativo é exatamente o que se quer
  // impedir, venha ele por onde vier. Vê-se com o stock do item trancado.
  await stockRepository.delete(
    movementId,
    movement.type !== 'out'
      ? {
          itemIds: [movement.itemId],
          check: (movements) => {
            const without = movements.filter((row) => row.id !== movementId);
            const shortfall = findStockShortfall(without, movement);
            if (!shortfall) return;
            const unit = movements[0]?.item.stockUnit
              ? ` ${movements[0].item.stockUnit}`
              : '';
            throw new BadRequestException(
              `Sem este movimento, "${movements[0]?.item.name ?? ''}" ficava a ${shortfall.quantity}${unit} a ${formatStockDay(shortfall.occurredAt)} — apaga primeiro as saídas que dependem dele`,
            );
          },
        }
      : undefined,
    (tx) =>
      companyRepository.recordAudit(
        {
          companyId,
          userId,
          entity: 'stock_movement',
          entityId: movementId,
          action: 'delete',
          label: null,
          before: stockMovementAuditFields(movement),
        },
        tx,
      ),
  );
}

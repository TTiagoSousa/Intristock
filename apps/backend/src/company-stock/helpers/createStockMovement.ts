import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyStockRepository } from '../repositories/prisma/prisma-company-stock-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyItemRepository } from 'src/company-item/repositories/prisma/prisma-company-item-repository';
import { CreateStockMovementDto } from '../dto/create-stock-movement.dto';
import {
  assertCompanyOwnership,
  assertEnoughStock,
  assertStockItem,
} from './assertStockInput';
import { findStockShortfall } from './findStockShortfall';
import { stockMovementAuditFields } from './stockMovementAuditFields';

export async function createStockMovement(
  userId: string,
  companyId: string,
  dto: CreateStockMovementDto,
  stockRepository: PrismaCompanyStockRepository,
  companyRepository: PrismaCompanyRepository,
  itemRepository: PrismaCompanyItemRepository,
) {
  await assertCompanyOwnership(userId, companyId, companyRepository, 'stock.create');
  const item = await assertStockItem(companyId, dto.itemId, itemRepository);

  if (dto.type === 'adjustment') {
    // Um acerto de zero não acerta nada
    if (dto.quantity === 0) {
      throw new BadRequestException('O acerto tem de ser diferente de zero');
    }
  } else if (dto.quantity <= 0) {
    throw new BadRequestException('A quantidade tem de ser maior do que zero');
  }

  // O custo unitário só faz sentido a entrar: à saída o custo é o médio das
  // entradas, calculado na leitura
  if (dto.type !== 'in' && dto.unitCost !== undefined) {
    throw new BadRequestException('O custo unitário só se indica nas entradas');
  }

  const data = {
    companyId,
    itemId: dto.itemId,
    type: dto.type,
    quantity: dto.quantity,
    unitCost: dto.type === 'in' ? (dto.unitCost ?? null) : null,
    sourceType: 'manual',
    paymentId: null,
    occurredAt: new Date(dto.occurredAt),
    note: dto.note ?? null,
  };

  // Uma saída não pode levar mais do que há em mão. O saldo não está guardado
  // em lado nenhum, por isso é calculado a partir dos movimentos do item — com o
  // stock dele trancado, na mesma transação da escrita, para duas saídas ao
  // mesmo tempo não verem as duas o mesmo saldo. E vê-se na data da saída e em
  // cada ponto depois dela: uma saída com data para trás não pode deixar a
  // descoberto as que já estavam registadas a seguir. Um acerto para baixo tira
  // do stock tal como uma saída, por isso passa pela mesma trava.
  // O fecho de períodos: um movimento não entra num período fechado
  await companyRepository.assertPeriodOpen(companyId, [data.occurredAt]);

  const takesOut =
    dto.type === 'out' || (dto.type === 'adjustment' && dto.quantity < 0);
  const requested = Math.abs(dto.quantity);

  return stockRepository.create(
    data,
    takesOut
      ? {
          itemIds: [dto.itemId],
          check: (movements) => {
            const point = {
              occurredAt: data.occurredAt,
              createdAt: new Date(),
            };
            const shortfall = findStockShortfall(
              [
                ...movements,
                {
                  id: '',
                  type: 'out',
                  quantity: requested,
                  unitCost: null,
                  ...point,
                },
              ],
              point,
            );
            if (shortfall) {
              assertEnoughStock(
                item.name,
                item.stockUnit,
                Number((shortfall.quantity + requested).toFixed(3)),
                requested,
              );
            }
          },
        }
      : undefined,
    (tx, movement) =>
      companyRepository.recordAudit(
        {
          companyId,
          userId,
          entity: 'stock_movement',
          entityId: movement.id,
          action: 'create',
          label: item.name,
          after: stockMovementAuditFields(movement),
        },
        tx,
      ),
  );
}

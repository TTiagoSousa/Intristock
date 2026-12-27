import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';
import { assertPeriodOpen } from 'src/company/helpers/assertPeriodOpen';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';
import { lockStockItems } from 'src/company-stock/repositories/prisma/prisma-company-stock-repository';
import {
  CompanyProductionRepository,
  ProductionActor,
  ProductionCompletion,
  ProductionDraftData,
  ProductionLines,
  ProductionWithRelations,
  productionInclude,
} from '../company-production-repository';
import { StockMovementWithItem } from 'src/company-stock/repositories/company-stock-repository';

const day = (value: Date) => value.toISOString().slice(0, 10);

// Os campos de uma produção que entram no registo de alterações
const auditFields = (production: ProductionWithRelations) => ({
  date: day(production.date),
  outputItemId: production.outputItemId,
  outputQuantity: production.outputQuantity,
  laborCost: production.laborCost,
  totalCost: production.totalCost,
  unitCost: production.unitCost,
  status: production.status,
  notes: production.notes,
  inputs: production.inputs.length,
  machines: production.usage.length,
});

const auditLabel = (production: ProductionWithRelations) =>
  `${production.outputItem.name} × ${Number(production.outputQuantity)}`;

/**
 * Tranca a produção até ao fim da transação: concluir, cancelar e mudar um
 * rascunho não correm ao mesmo tempo (um clique duplo não conclui duas vezes).
 */
const lockProduction = async (tx: Prisma.TransactionClient, id: string) => {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('production:' || ${id}::text))`;
  const production = await tx.companyProduction.findUnique({
    where: { id },
    include: productionInclude,
  });
  if (!production) throw new NotFoundException('Produção não encontrada');
  return production;
};

@Injectable()
export class PrismaCompanyProductionRepository implements CompanyProductionRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Uma página das produções (as mais recentes primeiro), mais o total. */
  async findPage(
    companyId: string,
    pagination: { skip: number; take: number },
    filters: { status?: string; itemId?: string },
  ) {
    const where: Prisma.CompanyProductionWhereInput = {
      companyId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.itemId ? { outputItemId: filters.itemId } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.companyProduction.findMany({
        where,
        include: {
          outputItem: {
            select: { id: true, name: true, slug: true, stockUnit: true },
          },
          _count: { select: { inputs: true, usage: true } },
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.companyProduction.count({ where }),
    ]);
    return { items, total };
  }

  async findById(id: string) {
    return this.prisma.companyProduction.findUnique({
      where: { id },
      include: productionInclude,
    });
  }

  // Os movimentos dos itens, sem trancar (a estimativa de um rascunho)
  async findItemMovements(
    companyId: string,
    itemIds: string[],
  ): Promise<StockMovementWithItem[]> {
    if (itemIds.length === 0) return [];
    return this.prisma.companyStockMovement.findMany({
      where: { companyId, itemId: { in: [...new Set(itemIds)] } },
      include: { item: { select: { id: true, name: true, stockUnit: true } } },
    });
  }

  /** As opções do formulário: os itens de stock ativos e as máquinas (ativos com horas). */
  async findOptions(companyId: string) {
    const [items, assets] = await this.prisma.$transaction([
      this.prisma.companyItem.findMany({
        where: { companyId, kind: 'stock', isActive: true },
        select: { id: true, name: true, slug: true, stockUnit: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.companyAsset.findMany({
        where: { companyId, usefulLifeHours: { gt: 0 } },
        select: {
          id: true,
          name: true,
          status: true,
          usefulLifeHours: true,
          acquisitionValue: true,
          acquisitionDate: true,
          depreciationRate: true,
          residualValue: true,
          disposedAt: true,
          disposalValue: true,
        },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { items, assets };
  }

  async createDraft(
    data: ProductionDraftData,
    lines: ProductionLines,
    actor: ProductionActor,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.companyProduction.create({
        data: {
          companyId: actor.companyId,
          createdById: actor.userId,
          ...data,
          inputs: { create: lines.inputs },
          usage: {
            create: lines.machines.map((machine) => ({
              assetId: machine.assetId,
              hours: machine.hours,
              date: data.date,
              createdById: actor.userId,
            })),
          },
        },
        include: productionInclude,
      });
      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'production',
        entityId: created.id,
        action: 'create',
        label: auditLabel(created),
        after: auditFields(created),
      });
      return created;
    });
  }

  // Só um rascunho muda; as listas que vierem substituem as que lá estavam
  async updateDraft(
    id: string,
    data: Partial<ProductionDraftData>,
    lines: Partial<ProductionLines>,
    actor: ProductionActor,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await lockProduction(tx, id);
      if (current.status !== 'draft') {
        throw new ConflictException('Só um rascunho se pode mudar');
      }

      await tx.companyProduction.update({ where: { id }, data });
      if (lines.inputs) {
        await tx.companyProductionInput.deleteMany({
          where: { productionId: id },
        });
        await tx.companyProductionInput.createMany({
          data: lines.inputs.map((input) => ({ ...input, productionId: id })),
        });
      }
      const date = data.date ?? current.date;
      if (lines.machines) {
        await tx.companyAssetUsage.deleteMany({ where: { productionId: id } });
        await tx.companyAssetUsage.createMany({
          data: lines.machines.map((machine) => ({
            productionId: id,
            assetId: machine.assetId,
            hours: machine.hours,
            date,
            createdById: actor.userId,
          })),
        });
      } else if (data.date) {
        // As horas da máquina ficam no dia da produção
        await tx.companyAssetUsage.updateMany({
          where: { productionId: id },
          data: { date },
        });
      }

      const updated = await tx.companyProduction.findUniqueOrThrow({
        where: { id },
        include: productionInclude,
      });
      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'production',
        entityId: id,
        action: 'update',
        label: auditLabel(updated),
        before: auditFields(current),
        after: auditFields(updated),
      });
      return updated;
    });
  }

  /**
   * Conclui um rascunho numa transação, com o stock das matérias-primas e da peça
   * trancado: o `plan` vê os movimentos (e lança se faltar stock), e grava-se o
   * que ele diz — as saídas com o custo congelado, a entrada da peça e os custos.
   */
  async complete(
    id: string,
    actor: ProductionActor,
    plan: (
      production: ProductionWithRelations,
      movements: StockMovementWithItem[],
    ) => ProductionCompletion,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await lockProduction(tx, id);
      if (current.status !== 'draft') {
        throw new ConflictException('Esta produção já não é um rascunho');
      }
      await assertPeriodOpen(tx, actor.companyId, [current.date]);

      const movements = await lockStockItems(tx, actor.companyId, [
        current.outputItemId,
        ...current.inputs.map((input) => input.itemId),
      ]);
      const completion = plan(current, movements);

      const common = {
        companyId: actor.companyId,
        sourceType: 'production',
        productionId: id,
        occurredAt: current.date,
      };
      // As saídas primeiro e a peça depois: no mesmo dia, é a ordem em que aconteceu
      for (const out of completion.outs) {
        await tx.companyStockMovement.create({
          data: {
            ...common,
            itemId: out.itemId,
            type: 'out',
            quantity: out.quantity,
            unitCost: out.unitCost,
          },
        });
      }
      await tx.companyStockMovement.create({
        data: {
          ...common,
          itemId: current.outputItemId,
          type: 'in',
          quantity: current.outputQuantity,
          unitCost: completion.unitCost,
        },
      });

      await tx.companyProduction.update({
        where: { id },
        data: {
          status: 'completed',
          totalCost: completion.totalCost,
          unitCost: completion.unitCost,
        },
      });
      const updated = await tx.companyProduction.findUniqueOrThrow({
        where: { id },
        include: productionInclude,
      });
      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'production',
        entityId: id,
        action: 'status',
        label: auditLabel(updated),
        before: auditFields(current),
        after: auditFields(updated),
      });
      return updated;
    });
  }

  /**
   * Desfaz uma produção: tira os movimentos dela (o `check` vê, com o stock
   * trancado, que sem a peça o que vem depois não fica negativo) e cancela-a
   * (`cancel`) ou apaga-a (`delete`, com as linhas e as horas).
   */
  async undo(
    id: string,
    mode: 'cancel' | 'delete',
    actor: ProductionActor,
    check: (
      production: ProductionWithRelations,
      movements: StockMovementWithItem[],
    ) => void,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const current = await lockProduction(tx, id);
      if (mode === 'cancel' && current.status !== 'completed') {
        throw new ConflictException('Só uma produção concluída se cancela');
      }

      if (current.status === 'completed') {
        await assertPeriodOpen(tx, actor.companyId, [current.date]);
        const movements = await lockStockItems(tx, actor.companyId, [
          current.outputItemId,
          ...current.inputs.map((input) => input.itemId),
        ]);
        check(current, movements);
        await tx.companyStockMovement.deleteMany({
          where: { productionId: id },
        });
      }

      if (mode === 'cancel') {
        await tx.companyProduction.update({
          where: { id },
          data: { status: 'cancelled' },
        });
      } else {
        await tx.companyProduction.delete({ where: { id } });
      }

      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'production',
        entityId: id,
        action: mode === 'cancel' ? 'status' : 'delete',
        label: auditLabel(current),
        before: auditFields(current),
        after:
          mode === 'cancel'
            ? { ...auditFields(current), status: 'cancelled' }
            : null,
      });
    });
  }
}

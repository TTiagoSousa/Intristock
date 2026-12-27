import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CompanyAssetUsage, Prisma } from 'src/generated/prisma/client/client';
import { assertPeriodOpen } from 'src/company/helpers/assertPeriodOpen';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';
import {
  AssetUsageActor,
  AssetUsageData,
  AssetUsageRow,
  CompanyAssetUsageRepository,
} from '../company-asset-usage-repository';

const usageInclude = {
  production: {
    select: {
      id: true,
      status: true,
      outputItem: { select: { id: true, name: true } },
    },
  },
};

const day = (value: Date) => value.toISOString().slice(0, 10);

const auditFields = (
  usage: Pick<CompanyAssetUsage, 'date' | 'hours' | 'note'>,
) => ({
  date: day(usage.date),
  hours: usage.hours,
  note: usage.note,
});

// As horas que contam: as à mão e as das produções concluídas (um rascunho ou
// uma produção cancelada não gastou a máquina)
const countedUsage = (assetId: string): Prisma.CompanyAssetUsageWhereInput => ({
  assetId,
  OR: [{ productionId: null }, { production: { status: 'completed' } }],
});

@Injectable()
export class PrismaCompanyAssetUsageRepository implements CompanyAssetUsageRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Uma página das horas (as mais recentes primeiro), mais o total que existe. */
  async findPage(assetId: string, pagination: { skip: number; take: number }) {
    const where = countedUsage(assetId);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.companyAssetUsage.findMany({
        where,
        include: usageInclude,
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
      }),
      this.prisma.companyAssetUsage.count({ where }),
    ]);
    return { items: items as AssetUsageRow[], total };
  }

  /** As horas que contam, as à mão e as das produções à parte. */
  async sumHours(assetId: string) {
    const [manual, production] = await this.prisma.$transaction([
      this.prisma.companyAssetUsage.aggregate({
        where: { assetId, productionId: null },
        _sum: { hours: true },
      }),
      this.prisma.companyAssetUsage.aggregate({
        where: { assetId, production: { status: 'completed' } },
        _sum: { hours: true },
      }),
    ]);
    return {
      manual: Number(manual._sum.hours ?? 0),
      production: Number(production._sum.hours ?? 0),
    };
  }

  async findById(id: string) {
    return this.prisma.companyAssetUsage.findUnique({ where: { id } });
  }

  /** O ativo com a moeda, o item e a compra de origem (a página dele). */
  async findAsset(id: string) {
    return this.prisma.companyAsset.findUnique({
      where: { id },
      include: {
        currency: { select: { id: true, shortCode: true, symbol: true } },
        item: { select: { id: true, name: true } },
        payment: { select: { id: true, reference: true, paymentDate: true } },
      },
    });
  }

  // Cada escrita vê o fecho de períodos e grava a linha do registo na mesma transação
  async create(assetId: string, data: AssetUsageData, actor: AssetUsageActor) {
    return this.prisma.$transaction(async (tx) => {
      await assertPeriodOpen(tx, actor.companyId, [data.date]);
      const usage = await tx.companyAssetUsage.create({
        data: { assetId, ...data, createdById: actor.userId },
      });
      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'asset_usage',
        entityId: usage.id,
        action: 'create',
        label: actor.assetName,
        after: auditFields(usage),
      });
      return usage;
    });
  }

  async update(
    id: string,
    data: Partial<AssetUsageData>,
    actor: AssetUsageActor,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.companyAssetUsage.findUnique({ where: { id } });
      if (!current)
        throw new NotFoundException('Registo de horas não encontrado');
      await assertPeriodOpen(tx, actor.companyId, [current.date, data.date]);
      const usage = await tx.companyAssetUsage.update({ where: { id }, data });
      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'asset_usage',
        entityId: id,
        action: 'update',
        label: actor.assetName,
        before: auditFields(current),
        after: auditFields(usage),
      });
      return usage;
    });
  }

  async delete(id: string, actor: AssetUsageActor) {
    await this.prisma.$transaction(async (tx) => {
      const current = await tx.companyAssetUsage.findUnique({ where: { id } });
      if (!current) return;
      await assertPeriodOpen(tx, actor.companyId, [current.date]);
      await tx.companyAssetUsage.delete({ where: { id } });
      await recordCompanyAudit(tx, {
        companyId: actor.companyId,
        userId: actor.userId,
        entity: 'asset_usage',
        entityId: id,
        action: 'delete',
        label: actor.assetName,
        before: auditFields(current),
      });
    });
  }
}

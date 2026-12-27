import { ConflictException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyItemRepository } from 'src/company-item/repositories/prisma/prisma-company-item-repository';
import { PrismaCompanyAssetUsageRepository } from 'src/company-asset/repositories/prisma/prisma-company-asset-usage-repository';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import {
  ProductionDraftData,
  ProductionLines,
} from '../repositories/company-production-repository';
import { UpdateProductionDto } from '../dto/production.dto';
import { assertProductionAccess } from './assertProductionAccess';
import { assertProductionLines } from './assertProductionLines';
import { loadProductionInCompany } from './loadProductionInCompany';

/** Muda um rascunho (o que vier; as listas substituem as que lá estavam). */
export async function updateProduction(
  userId: string,
  companyId: string,
  productionId: string,
  dto: UpdateProductionDto,
  productionRepository: PrismaCompanyProductionRepository,
  companyRepository: PrismaCompanyRepository,
  itemRepository: PrismaCompanyItemRepository,
  usageRepository: PrismaCompanyAssetUsageRepository,
) {
  await assertProductionAccess(
    userId,
    companyId,
    companyRepository,
    'production.create',
  );
  const current = await loadProductionInCompany(
    companyId,
    productionId,
    productionRepository,
  );
  if (current.status !== 'draft') {
    throw new ConflictException(
      'Só um rascunho se pode mudar — cancela a produção para a refazer',
    );
  }

  const date = dto.date ? new Date(dto.date) : current.date;
  const inputs =
    dto.inputs ??
    current.inputs.map((input) => ({
      itemId: input.itemId,
      quantity: Number(input.quantity),
    }));
  const machines =
    dto.machines ??
    current.usage.map((usage) => ({
      assetId: usage.assetId,
      hours: Number(usage.hours),
    }));
  await assertProductionLines(
    companyId,
    {
      date,
      outputItemId: dto.outputItemId ?? current.outputItemId,
      inputs,
      machines,
    },
    itemRepository,
    usageRepository,
  );

  const data: Partial<ProductionDraftData> = {};
  if (dto.date !== undefined) data.date = date;
  if (dto.outputItemId !== undefined) data.outputItemId = dto.outputItemId;
  if (dto.outputQuantity !== undefined)
    data.outputQuantity = dto.outputQuantity;
  if (dto.laborCost !== undefined) data.laborCost = dto.laborCost;
  if (dto.notes !== undefined) data.notes = dto.notes?.trim() || null;

  const lines: Partial<ProductionLines> = {};
  if (dto.inputs)
    lines.inputs = dto.inputs.map((input) => ({
      itemId: input.itemId,
      quantity: input.quantity,
    }));
  if (dto.machines)
    lines.machines = dto.machines.map((machine) => ({
      assetId: machine.assetId,
      hours: machine.hours,
    }));

  const updated = await productionRepository.updateDraft(
    productionId,
    data,
    lines,
    { companyId, userId },
  );
  return { id: updated.id };
}

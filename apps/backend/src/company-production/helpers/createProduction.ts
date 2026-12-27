import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyItemRepository } from 'src/company-item/repositories/prisma/prisma-company-item-repository';
import { PrismaCompanyAssetUsageRepository } from 'src/company-asset/repositories/prisma/prisma-company-asset-usage-repository';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import { CreateProductionDto } from '../dto/production.dto';
import { assertProductionAccess } from './assertProductionAccess';
import { assertProductionLines } from './assertProductionLines';

/** Um rascunho de produção: ainda não mexe no stock nem nas horas das máquinas. */
export async function createProduction(
  userId: string,
  companyId: string,
  dto: CreateProductionDto,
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

  const date = new Date(dto.date);
  const lines = { inputs: dto.inputs, machines: dto.machines ?? [] };
  await assertProductionLines(
    companyId,
    { date, outputItemId: dto.outputItemId, ...lines },
    itemRepository,
    usageRepository,
  );

  const created = await productionRepository.createDraft(
    {
      date,
      outputItemId: dto.outputItemId,
      outputQuantity: dto.outputQuantity,
      laborCost: dto.laborCost ?? null,
      notes: dto.notes?.trim() || null,
    },
    {
      inputs: lines.inputs.map((input) => ({
        itemId: input.itemId,
        quantity: input.quantity,
      })),
      machines: lines.machines.map((machine) => ({
        assetId: machine.assetId,
        hours: machine.hours,
      })),
    },
    { companyId, userId },
  );
  return { id: created.id };
}

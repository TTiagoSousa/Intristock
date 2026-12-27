import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';
import { AssetUsageData } from '../repositories/company-asset-usage-repository';
import { UpdateAssetUsageDto } from '../dto/asset-usage.dto';
import { assertCompanyOwnership } from './assertAssetInput';
import { assertUsageDate } from './assertUsageDate';
import { loadAssetInCompany } from './loadAssetInCompany';

/** Corrige horas registadas à mão; as de uma produção mudam-se na produção. */
export async function updateAssetUsage(
  userId: string,
  companyId: string,
  assetId: string,
  usageId: string,
  dto: UpdateAssetUsageDto,
  usageRepository: PrismaCompanyAssetUsageRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyOwnership(
    userId,
    companyId,
    companyRepository,
    'assets.edit',
  );
  const asset = await loadAssetInCompany(companyId, assetId, usageRepository);
  const usage = await usageRepository.findById(usageId);
  if (!usage || usage.assetId !== assetId) {
    throw new NotFoundException('Registo de horas não encontrado');
  }
  if (usage.productionId) {
    throw new BadRequestException(
      'Estas horas vêm de uma produção — muda-as na produção',
    );
  }

  const data: Partial<AssetUsageData> = {};
  if (dto.date !== undefined) {
    data.date = new Date(dto.date);
    assertUsageDate(asset, data.date);
  }
  if (dto.hours !== undefined) data.hours = dto.hours;
  if (dto.note !== undefined) data.note = dto.note?.trim() || null;

  return usageRepository.update(usageId, data, {
    companyId,
    userId,
    assetName: asset.name,
  });
}

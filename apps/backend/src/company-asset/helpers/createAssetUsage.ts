import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';
import { CreateAssetUsageDto } from '../dto/asset-usage.dto';
import { assertCompanyOwnership } from './assertAssetInput';
import { assertUsageDate } from './assertUsageDate';
import { loadAssetInCompany } from './loadAssetInCompany';

/** Regista à mão horas de uso de uma máquina (`assets.edit`). */
export async function createAssetUsage(
  userId: string,
  companyId: string,
  assetId: string,
  dto: CreateAssetUsageDto,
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
  const date = new Date(dto.date);
  assertUsageDate(asset, date);

  return usageRepository.create(
    assetId,
    { date, hours: dto.hours, note: dto.note?.trim() || null },
    { companyId, userId, assetName: asset.name },
  );
}

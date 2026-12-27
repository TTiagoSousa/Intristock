import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';

/** O ativo, que tem de ser desta empresa (de outra responde como se não existisse). */
export async function loadAssetInCompany(
  companyId: string,
  assetId: string,
  usageRepository: PrismaCompanyAssetUsageRepository,
) {
  const asset = await usageRepository.findAsset(assetId);
  if (!asset || asset.companyId !== companyId) {
    throw new NotFoundException('Ativo não encontrado');
  }
  return asset;
}

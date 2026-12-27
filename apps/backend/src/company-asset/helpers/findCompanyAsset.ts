import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';
import { assertCompanyOwnership } from './assertAssetInput';
import { calculateDepreciation } from './calculateDepreciation';
import { loadAssetInCompany } from './loadAssetInCompany';
import { summarizeAssetUsage } from './summarizeAssetUsage';

/**
 * A página de um ativo: a ficha, a amortização de hoje e o uso da máquina — as
 * horas gastas (à mão e nas produções concluídas), as que faltam da vida útil, o
 * custo por hora e o desgaste já consumido.
 */
export async function findCompanyAsset(
  userId: string,
  companyId: string,
  assetId: string,
  usageRepository: PrismaCompanyAssetUsageRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyOwnership(
    userId,
    companyId,
    companyRepository,
    'assets.view',
  );
  const asset = await loadAssetInCompany(companyId, assetId, usageRepository);
  const depreciation = calculateDepreciation(asset);
  const hours = await usageRepository.sumHours(assetId);

  return {
    ...asset,
    ...depreciation,
    usage: {
      ...summarizeAssetUsage(
        hours.manual + hours.production,
        asset.usefulLifeHours,
        depreciation.costPerHour,
      ),
      manualHours: Number(hours.manual.toFixed(2)),
      productionHours: Number(hours.production.toFixed(2)),
    },
  };
}

import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';
import { assertCompanyOwnership } from './assertAssetInput';
import { buildDepreciationSchedule } from './buildDepreciationSchedule';
import { loadAssetInCompany } from './loadAssetInCompany';

/** O mapa de amortizações do ativo: cada ano, a quota, o acumulado e o valor contabilístico. */
export async function findAssetSchedule(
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
  return buildDepreciationSchedule(asset);
}

import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';
import { assertCompanyOwnership } from './assertAssetInput';
import { loadAssetInCompany } from './loadAssetInCompany';

/** As horas da máquina, às páginas: as à mão e as das produções concluídas. */
export async function findAssetUsage(
  userId: string,
  companyId: string,
  assetId: string,
  pagination: { skip: number; take: number },
  usageRepository: PrismaCompanyAssetUsageRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyOwnership(
    userId,
    companyId,
    companyRepository,
    'assets.view',
  );
  await loadAssetInCompany(companyId, assetId, usageRepository);
  return usageRepository.findPage(assetId, pagination);
}

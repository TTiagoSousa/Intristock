import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { calculateDepreciation } from 'src/company-asset/helpers/calculateDepreciation';
import { PrismaCompanyProductionRepository } from '../repositories/prisma/prisma-company-production-repository';
import { assertProductionAccess } from './assertProductionAccess';

/**
 * O que o formulário de uma produção escolhe: os itens de stock (a peça e as
 * matérias-primas) e as máquinas (os ativos com vida útil em horas, com o custo
 * por hora). Lido daqui para quem só tem as permissões da produção.
 */
export async function findProductionOptions(
  userId: string,
  companyId: string,
  productionRepository: PrismaCompanyProductionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertProductionAccess(userId, companyId, companyRepository, [
    'production.view',
    'production.create',
  ]);
  const { items, assets } = await productionRepository.findOptions(companyId);
  return {
    items,
    assets: assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      status: asset.status,
      usefulLifeHours: asset.usefulLifeHours,
      costPerHour: calculateDepreciation(asset).costPerHour,
    })),
  };
}

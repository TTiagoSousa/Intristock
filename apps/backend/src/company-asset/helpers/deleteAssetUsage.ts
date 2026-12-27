import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAssetUsageRepository } from '../repositories/prisma/prisma-company-asset-usage-repository';
import { assertCompanyOwnership } from './assertAssetInput';
import { loadAssetInCompany } from './loadAssetInCompany';

/** Apaga horas registadas à mão; as de uma produção saem com ela. */
export async function deleteAssetUsage(
  userId: string,
  companyId: string,
  assetId: string,
  usageId: string,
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
      'Estas horas vêm de uma produção — cancela ou apaga a produção',
    );
  }

  await usageRepository.delete(usageId, {
    companyId,
    userId,
    assetName: asset.name,
  });
}

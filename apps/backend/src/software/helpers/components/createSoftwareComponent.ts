import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { CreateSoftwareComponentDto } from '../../dto/software-component.dto';
import { SOFTWARE_MAX_COMPONENTS } from '../../softwareOptions';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findSoftwareRecord } from '../findSoftwareRecord';
import { softwareComponentData } from './softwareComponentData';

/** Uma parte nova de um software (o site, a app Android, o servidor…), no fim da lista. */
export async function createSoftwareComponent(
  userId: string,
  companyId: string,
  softwareId: string,
  dto: CreateSoftwareComponentDto,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const software = await findSoftwareRecord(companyId, softwareId, repository);
  const existing = await repository.findComponents(software.id);
  if (existing.length >= SOFTWARE_MAX_COMPONENTS)
    throw new BadRequestException(
      `Um software tem no máximo ${SOFTWARE_MAX_COMPONENTS} partes`,
    );
  return repository.createComponent(software.id, {
    notes: '',
    ...softwareComponentData(dto),
    name: dto.name.trim(),
    kind: dto.kind,
  });
}

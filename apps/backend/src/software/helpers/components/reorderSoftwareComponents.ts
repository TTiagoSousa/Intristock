import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findSoftwareRecord } from '../findSoftwareRecord';
import { sameComponentSet } from './sameComponentSet';

/** Muda a ordem das partes: `ids` são todas, pela ordem em que ficam. Devolve-as já ordenadas. */
export async function reorderSoftwareComponents(
  userId: string,
  companyId: string,
  softwareId: string,
  ids: string[],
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
  if (
    !sameComponentSet(
      existing.map((component) => component.id),
      ids,
    )
  )
    throw new BadRequestException(
      'A ordem nova tem de ter todas as partes do software, cada uma uma vez',
    );
  await repository.reorderComponents(ids);
  return repository.findComponents(software.id);
}

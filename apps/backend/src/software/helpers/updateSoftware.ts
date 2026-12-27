import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { SoftwareInput } from '../repositories/software-repository';
import { UpdateSoftwareDto } from '../dto/software.dto';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { assertSoftwareReferences } from './assertSoftwareReferences';
import { findSoftwareRecord } from './findSoftwareRecord';
import { softwareDetailsData } from './softwareDetailsData';
import { softwareSlug } from './softwareSlug';

/**
 * Corrige um software; outro nome dá outro slug (o endereço da página muda). Com `labelIds`, as
 * etiquetas passam a ser essas.
 */
export async function updateSoftware(
  userId: string,
  companyId: string,
  softwareId: string,
  dto: UpdateSoftwareDto,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const software = await findSoftwareRecord(companyId, softwareId, repository);
  await assertSoftwareReferences(company, dto, repository);

  const data: Partial<SoftwareInput> = softwareDetailsData(dto);
  if (dto.name !== undefined && dto.name.trim() !== software.name) {
    data.name = dto.name.trim();
    data.slug = await softwareSlug(data.name, async (slug) => {
      const other = await repository.findBySlug(companyId, slug);
      return Boolean(other && other.id !== software.id);
    });
  }
  if (dto.kind !== undefined) data.kind = dto.kind;

  return repository.update(
    software.id,
    data,
    dto.labelIds && [...new Set(dto.labelIds)],
  );
}

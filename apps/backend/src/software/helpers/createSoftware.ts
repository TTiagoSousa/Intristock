import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { CreateSoftwareDto } from '../dto/software.dto';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { assertSoftwareReferences } from './assertSoftwareReferences';
import { softwareDetailsData } from './softwareDetailsData';
import { softwareSlug } from './softwareSlug';

/** Um software novo: o slug sai do nome, único na empresa; as etiquetas e o responsável são dela. */
export async function createSoftware(
  userId: string,
  companyId: string,
  dto: CreateSoftwareDto,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.create',
  );
  await assertSoftwareReferences(company, dto, repository);
  const name = dto.name.trim();
  const slug = await softwareSlug(name, async (slug) =>
    Boolean(await repository.findBySlug(companyId, slug)),
  );
  return repository.create(
    {
      status: 'idea',
      pricingModel: null,
      description: '',
      ...softwareDetailsData(dto),
      companyId,
      createdById: userId,
      name,
      slug,
      kind: dto.kind,
    },
    [...new Set(dto.labelIds ?? [])],
  );
}

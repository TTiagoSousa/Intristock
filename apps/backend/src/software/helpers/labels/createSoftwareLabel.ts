import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { CreateSoftwareLabelDto } from '../../dto/software-label.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';

/**
 * Uma etiqueta nova (o nome é único na empresa: um repetido é 409). Também se cria a meio do
 * formulário de um software novo, por isso basta poder criar ou editar software.
 */
export async function createSoftwareLabel(
  userId: string,
  companyId: string,
  dto: CreateSoftwareLabelDto,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(userId, companyId, companyRepository, [
    'software.create',
    'software.edit',
  ]);
  return repository.createLabel({
    companyId,
    name: dto.name.trim(),
    color: dto.color ?? 0,
  });
}

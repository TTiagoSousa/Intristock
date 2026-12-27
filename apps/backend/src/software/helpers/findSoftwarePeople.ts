import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from './assertSoftwareAccess';

/**
 * Quem pode ser o responsável de um software: o dono da empresa e os membros ativos com conta
 * (`isOwner` marca o dono). O formulário lê-a, por isso basta poder criar ou editar software.
 */
export async function findSoftwarePeople(
  userId: string,
  companyId: string,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    ['software.view', 'software.create', 'software.edit'],
  );
  const people = await repository.findPeople(companyId, company.createdById);
  return people.map((person) => ({
    ...person,
    isOwner: person.id === company.createdById,
  }));
}

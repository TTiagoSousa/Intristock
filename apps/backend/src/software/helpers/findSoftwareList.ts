import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from './assertSoftwareAccess';
import { flattenSoftwareLabels } from './flattenSoftwareLabels';

/**
 * O software da empresa, por nome, com o responsável, as etiquetas e quantos pagamentos,
 * repositórios e partes tem cada um. Também o
 * formulário de um pagamento a lê (o «Software»), por isso basta poder criar ou editar pagamentos.
 */
export async function findSoftwareList(
  userId: string,
  companyId: string,
  repository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(userId, companyId, companyRepository, [
    'software.view',
    'payments.create',
    'payments.edit',
  ]);
  return (await repository.findAll(companyId)).map(flattenSoftwareLabels);
}

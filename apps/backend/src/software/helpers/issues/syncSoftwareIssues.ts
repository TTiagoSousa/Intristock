import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findSoftwareRecord } from '../findSoftwareRecord';

/**
 * O «Atualizar» das issues de um software: lê já os repositórios dele no GitHub (`syncNow`, que
 * espera por uma leitura que já esteja a correr). Devolve, por repositório, quantas leu ou o erro.
 */
export async function syncSoftwareIssues(
  userId: string,
  companyId: string,
  idOrSlug: string,
  syncNow: (
    repositoryIds: string[],
  ) => Promise<{ id: string; count?: number; error?: string }[]>,
  softwareRepository: PrismaSoftwareRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.view',
  );
  const software = await findSoftwareRecord(
    companyId,
    idOrSlug,
    softwareRepository,
  );
  const repositories = await softwareRepository.findRepositories(software.id);
  return syncNow(repositories.map((repo) => repo.id));
}

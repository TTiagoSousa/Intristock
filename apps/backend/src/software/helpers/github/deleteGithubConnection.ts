import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';

/** Apaga a ligação e a lista dos repositórios dela (no GitHub não se mexe). */
export async function deleteGithubConnection(
  userId: string,
  companyId: string,
  connectionId: string,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const connection = await repository.findConnectionView(
    companyId,
    connectionId,
  );
  if (!connection) throw new NotFoundException('Ligação não encontrada');
  await repository.deleteConnection(connectionId);
  return { deleted: true };
}

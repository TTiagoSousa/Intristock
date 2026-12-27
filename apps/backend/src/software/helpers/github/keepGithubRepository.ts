import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';

/**
 * Uma ligação de antes (uma chave com vários repositórios) passa a ter um só: o escolhido fica
 * com ela; os outros que estão ligados a um software passam cada um para uma ligação nova com a
 * mesma chave (sem poder escrever nas issues até se lhe dar a dele), e os que não estão ligados
 * a nada saem (eram só a lista do que o token via).
 */
export async function keepGithubRepository(
  userId: string,
  companyId: string,
  connectionId: string,
  repositoryId: string,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const connection = await repository.findConnection(connectionId);
  if (!connection || connection.companyId !== companyId)
    throw new NotFoundException('Ligação não encontrada');
  const repos = await repository.findRepositories(connectionId);
  if (!repos.some((repo) => repo.id === repositoryId))
    throw new BadRequestException('Esse repositório não é desta chave');
  const result = await repository.splitConnection(connection, repositoryId);
  // Com um só, o «pode escrever» vê-se outra vez quando se trocar ou atualizar a chave
  await repository.updateConnection(connectionId, { canWriteIssues: false });
  return result;
}

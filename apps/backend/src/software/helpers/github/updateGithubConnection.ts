import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { UpdateGithubConnectionDto } from '../../dto/github.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { checkGithubToken } from './checkGithubToken';
import { encryptGithubToken } from './githubTokenOf';
import { probeIssueWrite } from './probeIssueWrite';

/**
 * Muda o nome, o intervalo, pausa ou retoma, ou troca a chave: o token novo tem de ver o
 * repositório da ligação (todos, numa antiga com vários) e volta a ver-se se pode escrever nas
 * issues. Retomar ou trocar a chave limpa o erro.
 */
export async function updateGithubConnection(
  userId: string,
  companyId: string,
  connectionId: string,
  dto: UpdateGithubConnectionDto,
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

  const data: Parameters<
    PrismaGithubConnectionRepository['updateConnection']
  >[1] = {};
  if (dto.token !== undefined) {
    const token = dto.token.trim();
    const { account, raw } = await checkGithubToken(token);
    const repos = await repository.findRepositories(connectionId);
    const missing = repos.filter(
      (repo) => !raw.some((item) => item.id === repo.githubId),
    );
    if (missing.length)
      throw new BadRequestException(
        `O token novo não vê ${missing.map((repo) => repo.fullName).join(', ')}`,
      );
    const only =
      repos.length === 1
        ? raw.find((item) => item.id === repos[0].githubId)
        : undefined;
    data.token = encryptGithubToken(companyId, token);
    data.canWriteIssues = only ? await probeIssueWrite(token, only) : false;
    data.lastError = null;
    data.accountLogin = account.login;
  }
  if (dto.name !== undefined) data.name = dto.name.trim();
  if (dto.pollMinutes !== undefined) data.pollMinutes = dto.pollMinutes;
  if (dto.paused !== undefined) {
    data.paused = dto.paused;
    if (!dto.paused) data.lastError = null;
  }

  await repository.updateConnection(connectionId, data);
  return (await repository.findConnectionView(companyId, connectionId))!;
}

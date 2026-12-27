import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { CreateGithubConnectionDto } from '../../dto/github.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { checkGithubToken, toRepositoryRow } from './checkGithubToken';
import { encryptGithubToken } from './githubTokenOf';
import { probeIssueWrite } from './probeIssueWrite';

/**
 * Liga um repositório do GitHub com a chave dele (um token fine-grained de um repositório): o
 * token tem de o ver, fica cifrado (é da empresa; quem o ligou fica só registado) e a ligação
 * tem esse repositório só, já ligado ao software. Vê-se logo se o token pode escrever nas
 * issues, sem escrever nada. Um repositório liga-se uma vez por empresa.
 */
export async function createGithubConnection(
  userId: string,
  companyId: string,
  dto: CreateGithubConnectionDto,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  if (
    dto.softwareId &&
    !(await repository.findSoftware(companyId, dto.softwareId))
  )
    throw new BadRequestException('O software não é desta empresa');

  const token = dto.token.trim();
  const { account, raw } = await checkGithubToken(token);
  const repo = raw.find((item) => item.id === dto.githubId);
  if (!repo) throw new BadRequestException('O token não vê esse repositório');
  if (await repository.findRepositoryByGithubId(companyId, repo.id))
    throw new ConflictException(
      'Esse repositório já está ligado nesta empresa (troca-lhe a chave nas Apps ligadas)',
    );

  const connection = await repository.createConnection(
    {
      companyId,
      name: dto.name?.trim() || repo.full_name,
      accountLogin: account.login,
      token: encryptGithubToken(companyId, token),
      pollMinutes: dto.pollMinutes ?? 5,
      canWriteIssues: await probeIssueWrite(token, repo),
      createdById: userId,
    },
    { ...toRepositoryRow(repo), softwareId: dto.softwareId ?? null },
  );
  await repository.updateConnection(connection.id, { syncedAt: new Date() });
  const [created] = await repository.findRepositories(connection.id);
  return {
    connection: (await repository.findConnectionView(
      companyId,
      connection.id,
    ))!,
    repositoryId: created.id,
  };
}

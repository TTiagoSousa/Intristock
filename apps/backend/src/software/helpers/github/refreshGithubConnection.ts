import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { toRepositoryRow, githubBadRequest } from './checkGithubToken';
import {
  fetchGithubRepo,
  GithubError,
  GITHUB_UNREACHABLE,
} from './githubClient';
import { githubTokenOf } from './githubTokenOf';
import { probeIssueWrite } from './probeIssueWrite';

/**
 * Volta a ler os repositórios da ligação no GitHub (o nome, a descrição, se é privado) e, com um
 * só, se a chave pode escrever nas issues. Uma falha fica no `lastError` e volta como 400.
 */
export async function refreshGithubConnection(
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
  const connection = await repository.findConnection(connectionId);
  if (!connection || connection.companyId !== companyId)
    throw new NotFoundException('Ligação não encontrada');
  const token = githubTokenOf(connection);
  const repos = await repository.findRepositories(connectionId);
  try {
    let canWrite = false;
    for (const repo of repos) {
      const fresh = await fetchGithubRepo(token, repo.fullName);
      await repository.updateRepository(repo.id, {
        meta: toRepositoryRow(fresh),
      });
      if (repos.length === 1) canWrite = await probeIssueWrite(token, fresh);
    }
    await repository.updateConnection(connectionId, {
      canWriteIssues: canWrite,
      lastError: null,
      syncedAt: new Date(),
    });
  } catch (error) {
    await repository.updateConnection(connectionId, {
      lastError:
        error instanceof GithubError ? error.message : GITHUB_UNREACHABLE,
    });
    throw githubBadRequest(error);
  }
  return (await repository.findConnectionView(companyId, connectionId))!;
}

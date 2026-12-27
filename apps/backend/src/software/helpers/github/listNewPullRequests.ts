import { NotFoundException } from '@nestjs/common';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import {
  GithubError,
  githubList,
  GithubPullRaw,
  GITHUB_UNREACHABLE,
} from './githubClient';
import {
  createdAfter,
  GithubPullRequest,
  repoPath,
  toPullRequest,
} from './githubItems';
import { githubTokenOf } from './githubTokenOf';

/**
 * Os pull requests abertos num repositório depois de `since` (todos os estados), do mais antigo
 * ao mais recente. Só leitura: por data de criação, do mais recente para trás, até à primeira
 * página que já chega a `since`. Uma falha fica no `lastError` da ligação e volta a atirar-se.
 */
export async function listNewPullRequests(
  repositoryId: string,
  since: Date,
  repository: PrismaGithubConnectionRepository,
): Promise<GithubPullRequest[]> {
  const repo = await repository.findRepository(repositoryId);
  if (!repo) throw new NotFoundException('Repositório não encontrado');
  try {
    const rows = await githubList<GithubPullRaw>(
      githubTokenOf(repo.connection),
      `${repoPath(repo.fullName)}/pulls`,
      { state: 'all', sort: 'created', direction: 'desc' },
      (page) =>
        page.some(
          (row) => new Date(row.created_at).getTime() <= since.getTime(),
        ),
    );
    return createdAfter(rows.map(toPullRequest), since);
  } catch (error) {
    await repository.updateConnection(repo.connectionId, {
      lastError:
        error instanceof GithubError ? error.message : GITHUB_UNREACHABLE,
    });
    throw error;
  }
}

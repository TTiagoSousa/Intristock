import { NotFoundException } from '@nestjs/common';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import {
  GithubError,
  GithubIssueRaw,
  githubList,
  GITHUB_UNREACHABLE,
} from './githubClient';
import { createdAfter, GithubIssue, repoPath, toIssue } from './githubItems';
import { githubTokenOf } from './githubTokenOf';

/**
 * As issues criadas num repositório depois de `since` (sem os PRs), da mais antiga à mais
 * recente. Só leitura. O `since` da API filtra pela atualização, por isso a lista vem por data de
 * criação, do mais recente para trás, e acaba na primeira página que já chega a `since`. Uma
 * falha fica no `lastError` da ligação e volta a atirar-se (um `GithubError`).
 */
export async function listNewIssues(
  repositoryId: string,
  since: Date,
  repository: PrismaGithubConnectionRepository,
): Promise<GithubIssue[]> {
  const repo = await repository.findRepository(repositoryId);
  if (!repo) throw new NotFoundException('Repositório não encontrado');
  try {
    const rows = await githubList<GithubIssueRaw>(
      githubTokenOf(repo.connection),
      `${repoPath(repo.fullName)}/issues`,
      {
        state: 'all',
        sort: 'created',
        direction: 'desc',
        since: since.toISOString(),
      },
      (page) =>
        page.some(
          (row) => new Date(row.created_at).getTime() <= since.getTime(),
        ),
    );
    return createdAfter(
      rows.filter((row) => !row.pull_request).map(toIssue),
      since,
    );
  } catch (error) {
    await repository.updateConnection(repo.connectionId, {
      lastError:
        error instanceof GithubError ? error.message : GITHUB_UNREACHABLE,
    });
    throw error;
  }
}

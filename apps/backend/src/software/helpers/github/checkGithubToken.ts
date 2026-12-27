import { BadRequestException } from '@nestjs/common';
import { GithubRepositoryRow } from '../../repositories/github-repository';
import {
  fetchGithubRepos,
  fetchGithubUser,
  GithubError,
  GithubRepo,
  GITHUB_UNREACHABLE,
} from './githubClient';
import { probeIssueWrite } from './probeIssueWrite';

export const toRepositoryRow = (repo: GithubRepo): GithubRepositoryRow => ({
  githubId: repo.id,
  fullName: repo.full_name,
  htmlUrl: repo.html_url,
  private: repo.private,
  defaultBranch: repo.default_branch ?? null,
  description: repo.description ?? null,
});

/** Uma falha do GitHub como 400, com a mensagem do caso. */
export const githubBadRequest = (error: unknown) =>
  new BadRequestException(
    error instanceof GithubError ? error.message : GITHUB_UNREACHABLE,
  );

/**
 * Valida o token no GitHub (`GET /user`) e devolve a conta e os repositórios a que ele chega
 * (`GET /user/repos`; um token fine-grained de um repositório só vê esse). Com um só, diz
 * também se o token pode escrever nas issues dele (`probeIssueWrite`, sem escrever nada).
 * Um token recusado, sem acesso ou limitado é um 400 com a mensagem do caso.
 */
export async function checkGithubToken(token: string) {
  try {
    const user = await fetchGithubUser(token);
    const repos = await fetchGithubRepos(token);
    return {
      account: {
        login: user.login,
        name: user.name,
        avatarUrl: user.avatar_url,
      },
      repositories: await Promise.all(
        repos.map(async (repo) => ({
          ...toRepositoryRow(repo),
          canWriteIssues:
            repos.length === 1 ? await probeIssueWrite(token, repo) : null,
        })),
      ),
      raw: repos,
    };
  } catch (error) {
    throw githubBadRequest(error);
  }
}

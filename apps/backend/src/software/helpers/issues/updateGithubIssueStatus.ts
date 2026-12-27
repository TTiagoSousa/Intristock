import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { GithubIssueStatus } from '../../softwareOptions';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import {
  GithubError,
  GithubIssueRaw,
  githubPatch,
  GITHUB_UNREACHABLE,
} from '../github/githubClient';
import { repoPath } from '../github/githubItems';
import { githubTokenOf } from '../github/githubTokenOf';
import { githubChangeFor } from './githubChangeFor';

export type GithubWriteResult =
  | 'updated'
  | 'local'
  | 'failed'
  | 'none'
  | 'missing';

export const ISSUE_MISSING_MESSAGE = 'A issue já não existe no GitHub';

/**
 * Muda o estado de uma issue no IntriStock (grava quem e quando). Para `done` ou `cancelled`
 * fecha-a no GitHub (`state_reason` completed ou not_planned) e de volta reabre-a, só com uma
 * chave que pode escrever nas issues; senão (ou num PR) fica só cá — `github` diz o que
 * aconteceu: `updated` (com o `updated_at` que o GitHub devolve), `local` (só cá), `failed`
 * (o GitHub recusou: fica só cá; só um 401/403 faz a chave deixar de contar como podendo
 * escrever), `missing` (404: a issue já não existe lá — sai das listas e o estado não muda)
 * ou `none` (não havia nada a mudar lá).
 */
export async function updateGithubIssueStatus(
  userId: string,
  companyId: string,
  issueId: string,
  status: GithubIssueStatus,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
  patch: typeof githubPatch = githubPatch,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const issue = await repository.findIssue(issueId);
  if (!issue || issue.companyId !== companyId || issue.state === 'deleted')
    throw new NotFoundException('Issue não encontrada');

  const change = githubChangeFor(issue, status);
  const connection = issue.repository.connection;
  let github: GithubWriteResult = change ? 'local' : 'none';
  let message: string | null = null;
  const data: Parameters<PrismaGithubConnectionRepository['updateIssue']>[1] = {
    status,
    statusChangedAt: new Date(),
    statusChangedById: userId,
  };

  if (change && connection.canWriteIssues) {
    try {
      const updated = await patch<GithubIssueRaw>(
        githubTokenOf(connection),
        `${repoPath(issue.repository.fullName)}/issues/${issue.number}`,
        change,
      );
      data.state = updated.state === 'closed' ? 'closed' : 'open';
      data.closedAt = updated.closed_at ? new Date(updated.closed_at) : null;
      data.updatedAtGithub = new Date(updated.updated_at);
      github = 'updated';
    } catch (error) {
      if (error instanceof GithubError && error.status === 404) {
        await repository.markIssueDeleted(issue.id);
        return {
          issue: null,
          github: 'missing' as const,
          message: ISSUE_MISSING_MESSAGE,
        };
      }
      github = 'failed';
      message =
        error instanceof GithubError ? error.message : GITHUB_UNREACHABLE;
      if (
        error instanceof GithubError &&
        (error.status === 401 || error.status === 403) &&
        !error.rateLimited
      )
        await repository.updateConnection(connection.id, {
          canWriteIssues: false,
        });
    }
  }

  return {
    issue: await repository.updateIssue(issue.id, data),
    github,
    message,
  };
}

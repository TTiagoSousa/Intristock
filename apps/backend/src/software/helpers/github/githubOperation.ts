import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import {
  GithubError,
  githubGet,
  GithubIssueRaw,
  githubList,
  githubPatch,
  githubPost,
  GithubPullRaw,
  GITHUB_UNREACHABLE,
} from './githubClient';
import { repoPath, toIssue, toPullRequest } from './githubItems';
import { githubTokenOf } from './githubTokenOf';

/** As operações dos passos do GitHub dos workflows. */
export const GITHUB_OPERATIONS = [
  'issues.list',
  'issue.get',
  'issue.create',
  'issue.comment',
  'issue.close',
  'issue.reopen',
  'pulls.list',
  'runs.list',
] as const;
const WRITES = new Set([
  'issue.create',
  'issue.comment',
  'issue.close',
  'issue.reopen',
]);

type ActionsRun = {
  id: number;
  name: string | null;
  status: string | null;
  conclusion: string | null;
  head_branch: string | null;
  event: string;
  html_url: string;
  created_at: string;
  run_number: number;
};

type CommentRaw = { id: number; html_url: string; body?: string | null };

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const take = (value: unknown) =>
  Math.min(100, Math.max(1, Math.floor(Number(value) || 20)));
const numberOf = (value: unknown) => {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1)
    throw new BadRequestException('O número da issue não é um número');
  return number;
};
/** A marca escondida das escritas de um passo (`<!-- … -->` no fim do texto). */
const markOf = (params: Record<string, unknown>) => {
  const marker = text(params.marker)
    .replace(/[^\w:.-]/g, '')
    .slice(0, 200);
  return marker ? `<!-- ${marker} -->` : '';
};

/**
 * Uma operação de um passo de um workflow num repositório ligado da empresa, pela chave da
 * ligação: listar e ler issues, abrir, comentar, fechar e reabrir, listar PRs e as execuções
 * do GitHub Actions. As escritas pedem uma chave que escreva nas issues
 * (`canWriteIssues`) e uma ligação ativa; abrir e comentar levam a marca do passo e, se já
 * houver uma com ela (uma repetição), devolvem essa em vez de criar outra.
 */
export async function githubOperation(
  companyId: string,
  repositoryId: string,
  operation: string,
  params: Record<string, unknown>,
  repository: PrismaGithubConnectionRepository,
): Promise<Record<string, unknown>> {
  const repo = await repository.findRepository(repositoryId);
  if (!repo || repo.companyId !== companyId)
    throw new NotFoundException(
      'O repositório já não está ligado nesta empresa',
    );
  if (!(GITHUB_OPERATIONS as readonly string[]).includes(operation))
    throw new BadRequestException('Essa operação do GitHub não existe');
  if (WRITES.has(operation)) {
    if (repo.connection.paused)
      throw new BadRequestException('A ligação ao GitHub está em pausa');
    if (!repo.connection.canWriteIssues)
      throw new BadRequestException(
        'A chave do GitHub deste repositório não pode escrever nas issues',
      );
  }
  const token = githubTokenOf(repo.connection);
  const base = repoPath(repo.fullName);
  const mark = markOf(params);
  try {
    switch (operation) {
      case 'issues.list': {
        const labels = Array.isArray(params.labels)
          ? params.labels.join(',')
          : '';
        const rows = await githubGet<GithubIssueRaw[]>(
          token,
          `${base}/issues`,
          {
            state: text(params.state) || 'open',
            per_page: take(params.take),
            sort: 'created',
            direction: 'desc',
            ...(labels ? { labels } : {}),
          },
        );
        const issues = rows.filter((row) => !row.pull_request).map(toIssue);
        return { issues, count: issues.length };
      }
      case 'issue.get': {
        const row = await githubGet<GithubIssueRaw>(
          token,
          `${base}/issues/${numberOf(params.number)}`,
        );
        return { issue: toIssue(row) };
      }
      case 'issue.create': {
        if (mark) {
          const recent = await githubGet<GithubIssueRaw[]>(
            token,
            `${base}/issues`,
            {
              state: 'all',
              sort: 'created',
              direction: 'desc',
              per_page: 30,
            },
          );
          const existing = recent.find((row) =>
            (row.body ?? '').includes(mark),
          );
          if (existing) return { issue: toIssue(existing), created: false };
        }
        const body = [text(params.body), mark].filter(Boolean).join('\n\n');
        const row = await githubPost<GithubIssueRaw>(token, `${base}/issues`, {
          title: text(params.title).slice(0, 256),
          body,
          ...(Array.isArray(params.labels) && params.labels.length
            ? { labels: params.labels }
            : {}),
        });
        return { issue: toIssue(row), created: true };
      }
      case 'issue.comment': {
        const number = numberOf(params.number);
        if (mark) {
          const comments = await githubList<CommentRaw>(
            token,
            `${base}/issues/${number}/comments`,
          );
          const existing = comments.find((row) =>
            (row.body ?? '').includes(mark),
          );
          if (existing)
            return {
              commentId: existing.id,
              url: existing.html_url,
              created: false,
            };
        }
        const row = await githubPost<CommentRaw>(
          token,
          `${base}/issues/${number}/comments`,
          { body: [text(params.body), mark].filter(Boolean).join('\n\n') },
        );
        return { commentId: row.id, url: row.html_url, created: true };
      }
      case 'issue.close':
      case 'issue.reopen': {
        const close = operation === 'issue.close';
        const row = await githubPatch<GithubIssueRaw>(
          token,
          `${base}/issues/${numberOf(params.number)}`,
          close
            ? {
                state: 'closed',
                state_reason:
                  params.reason === 'not_planned' ? 'not_planned' : 'completed',
              }
            : { state: 'open' },
        );
        return { issue: toIssue(row) };
      }
      case 'pulls.list': {
        const rows = await githubGet<GithubPullRaw[]>(token, `${base}/pulls`, {
          state: text(params.state) || 'open',
          per_page: take(params.take),
          sort: 'created',
          direction: 'desc',
        });
        const pulls = rows.map(toPullRequest);
        return { pulls, count: pulls.length };
      }
      default: {
        const status = text(params.status);
        const branch = text(params.branch);
        const page = await githubGet<{
          total_count: number;
          workflow_runs: ActionsRun[];
        }>(token, `${base}/actions/runs`, {
          per_page: take(params.take),
          ...(status ? { status } : {}),
          ...(branch ? { branch } : {}),
        });
        const runs = page.workflow_runs.map((row) => ({
          id: row.id,
          number: row.run_number,
          name: row.name,
          status: row.status,
          conclusion: row.conclusion,
          branch: row.head_branch,
          event: row.event,
          url: row.html_url,
          createdAt: row.created_at,
        }));
        return { runs, count: runs.length, total: page.total_count };
      }
    }
  } catch (error) {
    if (error instanceof GithubError)
      throw new BadRequestException(error.message);
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException(GITHUB_UNREACHABLE);
  }
}

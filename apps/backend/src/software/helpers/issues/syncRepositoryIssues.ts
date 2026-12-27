import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import {
  GithubIssueSyncTarget,
  IssuesBackfill,
} from '../../repositories/github-repository';
import {
  GithubError,
  GithubIssueRaw,
  githubGet,
  GITHUB_UNREACHABLE,
  MAX_PAGES,
} from '../github/githubClient';
import { repoPath } from '../github/githubItems';
import { githubTokenOf } from '../github/githubTokenOf';
import { githubIssueRow } from './githubIssueRow';
import { issueStatusAfterSync } from './issueStatusAfterSync';
import { readIssuesBackfill } from './readIssuesBackfill';

// Volta um bocado atrás da última leitura (os relógios e o que mudou durante ela)
const OVERLAP_MS = 2 * 60_000;
const PER_PAGE = 100;

/** Uma página da lista das issues (`/issues?state=all&sort=updated&direction=asc`). */
export type FetchIssuesPage = (params: {
  since: string | null;
  page: number;
}) => Promise<GithubIssueRaw[]>;

const fetchPageOf =
  (target: GithubIssueSyncTarget): FetchIssuesPage =>
  async ({ since, page }) => {
    const rows = await githubGet<GithubIssueRaw[]>(
      githubTokenOf(target.connection),
      `${repoPath(target.fullName)}/issues`,
      {
        state: 'all',
        sort: 'updated',
        direction: 'asc',
        per_page: PER_PAGE,
        page,
        ...(since ? { since } : {}),
      },
    );
    if (!Array.isArray(rows)) throw new GithubError(GITHUB_UNREACHABLE, null);
    return rows;
  };

/**
 * Lê as issues e os PRs de um repositório (na primeira vez todas, depois as que mudaram desde
 * a última leitura) e grava cada página antes de pedir a seguinte, com o estado do IntriStock
 * que o GitHub mudou (`issueStatusAfterSync`). Uma linha só se escreve se o `updated_at` do
 * GitHub for mais recente do que o guardado (uma leitura atrasada não desfaz o que se acabou
 * de mudar cá).
 *
 * Vai do mais antigo ao mais recente e cada página pede-se pelo `since` da última issue lida
 * (o `page` só avança quando uma página inteira tem a mesma hora): o que muda durante a
 * leitura não faz saltar nenhuma. Ao fim de `maxPages` páginas pára e deixa onde ia em
 * `cursors.issuesBackfill`, sem marcar a leitura como feita (`issuesSyncedAt`): a volta
 * seguinte continua dali. Uma falha fica no `lastError` da ligação e volta como erro; uma
 * volta boa limpa-o. Devolve quantas leu.
 */
export async function syncRepositoryIssues(
  target: GithubIssueSyncTarget,
  repository: PrismaGithubConnectionRepository,
  options: { fetchPage?: FetchIssuesPage; maxPages?: number } = {},
): Promise<number> {
  const fetchPage = options.fetchPage ?? fetchPageOf(target);
  const maxPages = options.maxPages ?? MAX_PAGES;
  const startedAt = new Date();
  const previous = readIssuesBackfill(target.cursors);
  let since =
    previous?.since ??
    (target.issuesSyncedAt
      ? new Date(target.issuesSyncedAt.getTime() - OVERLAP_MS).toISOString()
      : null);
  let page = previous?.page ?? 1;
  let count = 0;
  let done = false;

  try {
    for (let request = 0; request < maxPages; request++) {
      const raws = await fetchPage({ since, page });
      await saveChunk(target, raws, startedAt, repository);
      count += raws.length;
      if (raws.length < PER_PAGE) {
        done = true;
        break;
      }
      const last = raws[raws.length - 1].updated_at;
      if (since !== null && Date.parse(last) <= Date.parse(since)) page++;
      else {
        since = last;
        page = 1;
      }
    }
  } catch (error) {
    const message =
      error instanceof GithubError ? error.message : GITHUB_UNREACHABLE;
    await repository.updateConnection(target.connection.id, {
      lastError: message,
    });
    throw error instanceof GithubError ? error : new GithubError(message, null);
  }

  const backfill: IssuesBackfill | null = done
    ? null
    : {
        since,
        page,
        startedAt: previous?.startedAt ?? startedAt.toISOString(),
      };
  await repository.finishIssueSync(target.id, {
    syncedAt: done ? startedAt : null,
    backfill,
  });
  await repository.updateConnection(target.connection.id, {
    lastError: null,
    syncedAt: startedAt,
  });
  return count;
}

async function saveChunk(
  target: GithubIssueSyncTarget,
  raws: GithubIssueRaw[],
  syncedAt: Date,
  repository: PrismaGithubConnectionRepository,
) {
  if (!raws.length) return;
  const existing = new Map(
    (
      await repository.findIssueStates(
        target.id,
        raws.map((raw) => raw.number),
      )
    ).map((row) => [row.number, row]),
  );
  const rows = raws.flatMap((raw) => {
    const row = githubIssueRow(raw);
    const known = existing.get(raw.number);
    // Já está igual ou mais recente cá (a escrita de volta grava o `updated_at` do GitHub)
    if (known && known.updatedAtGithub >= row.updatedAtGithub) return [];
    return [
      {
        row,
        id: known?.id,
        status: issueStatusAfterSync(known, {
          state: row.state,
          stateReason: raw.state_reason,
        }),
      },
    ];
  });
  if (rows.length)
    await repository.saveIssues(target.id, target.companyId, rows, syncedAt);
}

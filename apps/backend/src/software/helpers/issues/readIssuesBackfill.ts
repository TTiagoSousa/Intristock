import { IssuesBackfill } from '../../repositories/github-repository';

/** A chave de `GithubRepository.cursors` onde fica uma leitura das issues a meio. */
export const ISSUES_BACKFILL_KEY = 'issuesBackfill';

/** Onde ia uma leitura das issues que parou no limite de páginas (ou `null`). */
export function readIssuesBackfill(cursors: unknown): IssuesBackfill | null {
  if (!cursors || typeof cursors !== 'object' || Array.isArray(cursors))
    return null;
  const raw = (cursors as Record<string, unknown>)[ISSUES_BACKFILL_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const since = typeof value.since === 'string' ? value.since : null;
  const page =
    typeof value.page === 'number' && Number.isInteger(value.page)
      ? Math.max(1, value.page)
      : 1;
  const startedAt =
    typeof value.startedAt === 'string'
      ? value.startedAt
      : new Date().toISOString();
  return { since, page, startedAt };
}

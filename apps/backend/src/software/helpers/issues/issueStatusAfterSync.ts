import { GithubIssueStatus } from '../../softwareOptions';

/**
 * O estado no IntriStock de uma issue que veio do GitHub (ou `undefined` = fica o que tem):
 * - nova: aberta → `todo`; fechada → `done` (a «não planeada» → `cancelled`);
 * - o GitHub fechou-a → `done`, menos se já estava `cancelled` (ou `done`);
 * - o GitHub reabriu-a e estava `done` ou `cancelled` → `todo`.
 */
export function issueStatusAfterSync(
  existing: { state: string; status: string } | undefined,
  incoming: { state: string; stateReason?: string | null },
): GithubIssueStatus | undefined {
  if (!existing) {
    if (incoming.state !== 'closed') return 'todo';
    return incoming.stateReason === 'not_planned' ? 'cancelled' : 'done';
  }
  if (existing.state === incoming.state) return undefined;
  if (incoming.state === 'closed')
    return existing.status === 'cancelled' || existing.status === 'done'
      ? undefined
      : 'done';
  return existing.status === 'done' || existing.status === 'cancelled'
    ? 'todo'
    : undefined;
}

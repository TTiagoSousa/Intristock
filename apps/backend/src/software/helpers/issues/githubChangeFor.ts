import { GithubIssueStatus } from '../../softwareOptions';

const CLOSED: GithubIssueStatus[] = ['done', 'cancelled'];

/**
 * O que mudar no GitHub quando o estado de uma issue muda no IntriStock (`null` = nada): para
 * `done` fecha-a como concluída, para `cancelled` como não planeada (ou muda o motivo, se já
 * estava fechada com o outro), e de um desses para outro estado reabre-a. Os PRs não se fecham
 * nem reabrem daqui.
 */
export function githubChangeFor(
  issue: { kind: string; state: string; status: string },
  next: GithubIssueStatus,
):
  | { state: 'closed'; state_reason: 'completed' | 'not_planned' }
  | {
      state: 'open';
      state_reason: 'reopened';
    }
  | null {
  if (issue.kind !== 'issue' || issue.status === next) return null;
  if (CLOSED.includes(next))
    return {
      state: 'closed',
      state_reason: next === 'done' ? 'completed' : 'not_planned',
    };
  if (issue.state === 'closed')
    return { state: 'open', state_reason: 'reopened' };
  return null;
}

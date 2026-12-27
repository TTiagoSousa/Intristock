import { GithubIssueRow } from '../../repositories/github-repository';
import { GithubIssueRaw } from '../github/githubClient';

/** Uma issue (ou um PR, que a lista das issues também traz) como se grava em `GithubIssue`. */
export function githubIssueRow(raw: GithubIssueRaw): GithubIssueRow {
  return {
    githubId: BigInt(raw.id),
    number: raw.number,
    kind: raw.pull_request ? 'pull' : 'issue',
    title: raw.title.slice(0, 500),
    body: (raw.body ?? '').slice(0, 20_000),
    state: raw.state === 'closed' ? 'closed' : 'open',
    draft: Boolean(raw.draft),
    mergedAt: raw.pull_request?.merged_at
      ? new Date(raw.pull_request.merged_at)
      : null,
    labels: (raw.labels ?? [])
      .map((label) => (typeof label === 'string' ? label : (label.name ?? '')))
      .filter(Boolean),
    author: raw.user?.login ?? null,
    assignees: (raw.assignees ?? []).map((user) => user.login),
    comments: raw.comments ?? 0,
    url: raw.html_url,
    openedAt: new Date(raw.created_at),
    updatedAtGithub: new Date(raw.updated_at),
    closedAt: raw.closed_at ? new Date(raw.closed_at) : null,
  };
}

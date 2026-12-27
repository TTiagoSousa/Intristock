import { GithubIssueRaw, GithubPullRaw } from './githubClient';

/** Uma issue nova, como os workflows a leem (sem os PRs, que o GitHub também lista como issues). */
export interface GithubIssue {
  id: number;
  number: number;
  title: string;
  body: string;
  url: string;
  state: string;
  author: string | null;
  labels: string[];
  createdAt: Date;
}

export interface GithubPullRequest extends GithubIssue {
  draft: boolean;
  mergedAt: Date | null;
  headRef: string | null;
  baseRef: string | null;
}

const labelNames = (labels: ({ name?: string } | string)[]) =>
  labels
    .map((label) => (typeof label === 'string' ? label : (label.name ?? '')))
    .filter(Boolean);

export const toIssue = (raw: GithubIssueRaw): GithubIssue => ({
  id: raw.id,
  number: raw.number,
  title: raw.title,
  body: raw.body ?? '',
  url: raw.html_url,
  state: raw.state,
  author: raw.user?.login ?? null,
  labels: labelNames(raw.labels ?? []),
  createdAt: new Date(raw.created_at),
});

export const toPullRequest = (raw: GithubPullRaw): GithubPullRequest => ({
  ...toIssue({ ...raw, labels: raw.labels ?? [] }),
  draft: Boolean(raw.draft),
  mergedAt: raw.merged_at ? new Date(raw.merged_at) : null,
  headRef: raw.head?.ref ?? null,
  baseRef: raw.base?.ref ?? null,
});

/** `owner/name` → `/repos/owner/name`, cada parte codificada. */
export const repoPath = (fullName: string) =>
  `/repos/${fullName
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')}`;

/** Os criados depois de `since`, do mais antigo ao mais recente (a ordem em que um workflow os trata). */
export const createdAfter = <T extends { createdAt: Date }>(
  rows: T[],
  since: Date,
) =>
  rows
    .filter((row) => row.createdAt.getTime() > since.getTime())
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());

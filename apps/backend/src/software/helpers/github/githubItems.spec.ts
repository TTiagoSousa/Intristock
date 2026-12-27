import { createdAfter, repoPath, toIssue, toPullRequest } from './githubItems';

const raw = {
  id: 1,
  number: 7,
  title: 'Bug',
  body: null,
  html_url: 'https://github.com/a/b/issues/7',
  state: 'open',
  created_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-21T10:00:00Z',
  user: { login: 'tiago' },
  labels: [{ name: 'bug' }, 'urgent', {}],
};

describe('githubItems', () => {
  it('normaliza uma issue', () => {
    expect(toIssue(raw)).toEqual({
      id: 1,
      number: 7,
      title: 'Bug',
      body: '',
      url: 'https://github.com/a/b/issues/7',
      state: 'open',
      author: 'tiago',
      labels: ['bug', 'urgent'],
      createdAt: new Date('2026-12-20T10:00:00Z'),
    });
  });

  it('normaliza um PR', () => {
    const pr = toPullRequest({
      ...raw,
      labels: [],
      draft: true,
      merged_at: null,
      head: { ref: 'feat' },
      base: { ref: 'develop' },
    });
    expect(pr).toMatchObject({
      draft: true,
      mergedAt: null,
      headRef: 'feat',
      baseRef: 'develop',
    });
  });

  it('só os criados depois da data, do mais antigo ao mais recente', () => {
    const since = new Date('2026-12-20T00:00:00Z');
    const rows = [
      { createdAt: new Date('2026-12-22T00:00:00Z') },
      { createdAt: new Date('2026-12-19T00:00:00Z') },
      { createdAt: new Date('2026-12-21T00:00:00Z') },
      { createdAt: since },
    ];
    expect(
      createdAfter(rows, since).map((row) =>
        row.createdAt.toISOString().slice(0, 10),
      ),
    ).toEqual(['2026-12-21', '2026-12-22']);
  });

  it('codifica o caminho do repositório', () => {
    expect(repoPath('owner/my repo')).toBe('/repos/owner/my%20repo');
  });
});

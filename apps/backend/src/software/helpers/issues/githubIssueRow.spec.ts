import { githubIssueRow } from './githubIssueRow';

describe('githubIssueRow', () => {
  it('lê um PR da lista das issues, com as etiquetas e quem está atribuído', () => {
    const row = githubIssueRow({
      id: 4242,
      number: 7,
      title: 'Corrigir o login',
      body: null,
      html_url: 'https://github.com/o/r/pull/7',
      state: 'closed',
      created_at: '2026-12-01T10:00:00Z',
      updated_at: '2026-12-02T10:00:00Z',
      closed_at: '2026-12-02T10:00:00Z',
      user: { login: 'ana' },
      labels: [{ name: 'bug' }, 'ui'],
      assignees: [{ login: 'rui' }],
      pull_request: { merged_at: '2026-12-02T10:00:00Z' },
      comments: 3,
    });
    expect(row).toMatchObject({
      number: 7,
      kind: 'pull',
      state: 'closed',
      body: '',
      labels: ['bug', 'ui'],
      author: 'ana',
      assignees: ['rui'],
      comments: 3,
    });
    expect(row.mergedAt).toEqual(new Date('2026-12-02T10:00:00Z'));
    expect(typeof row.githubId).toBe('bigint');
  });
});

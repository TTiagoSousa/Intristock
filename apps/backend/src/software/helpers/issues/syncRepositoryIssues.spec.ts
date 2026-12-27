/* eslint-disable @typescript-eslint/require-await -- as falsificações dos repositórios */
import { GithubIssueRaw } from '../github/githubClient';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { GithubIssueSyncTarget } from '../../repositories/github-repository';
import { FetchIssuesPage, syncRepositoryIssues } from './syncRepositoryIssues';

const raw = (number: number, updatedAt: string): GithubIssueRaw => ({
  id: number,
  number,
  title: `Issue ${number}`,
  body: null,
  html_url: `https://github.com/o/r/issues/${number}`,
  state: 'open',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: updatedAt,
  user: { login: 'ana' },
  labels: [],
});

// Uma página de 100, cada issue um segundo depois da anterior a partir de `start`
const fullPage = (from: number, start: number) =>
  Array.from({ length: 100 }, (_, index) =>
    raw(from + index, new Date(start + index * 1000).toISOString()),
  );

const target = (
  extra: Partial<GithubIssueSyncTarget> = {},
): GithubIssueSyncTarget => ({
  id: 'repo',
  companyId: 'co',
  fullName: 'o/r',
  issuesSyncedAt: null,
  cursors: {},
  connection: { id: 'conn' } as GithubIssueSyncTarget['connection'],
  ...extra,
});

const fakeRepository = (
  known: { number: number; updatedAtGithub: Date }[] = [],
) => {
  const repo = {
    findIssueStates: jest.fn(async (_id: string, numbers: number[]) =>
      known
        .filter((row) => numbers.includes(row.number))
        .map((row) => ({
          id: `id-${row.number}`,
          number: row.number,
          state: 'open',
          status: 'todo',
          updatedAtGithub: row.updatedAtGithub,
        })),
    ),
    saveIssues: jest.fn(async () => undefined),
    finishIssueSync: jest.fn(async () => undefined),
    updateConnection: jest.fn(async () => undefined),
  };
  return repo;
};
const asRepo = (repo: ReturnType<typeof fakeRepository>) =>
  repo as unknown as PrismaGithubConnectionRepository;

describe('syncRepositoryIssues', () => {
  it('grava cada página e, no fim da lista, marca a leitura como feita', async () => {
    const start = Date.parse('2026-03-01T00:00:00Z');
    const pages = [fullPage(1, start), [raw(101, '2026-03-02T00:00:00Z')]];
    const fetchPage = jest.fn<
      ReturnType<FetchIssuesPage>,
      Parameters<FetchIssuesPage>
    >(async () => pages.shift() ?? []);
    const repo = fakeRepository();

    const count = await syncRepositoryIssues(target(), asRepo(repo), {
      fetchPage,
    });

    expect(count).toBe(101);
    expect(repo.saveIssues).toHaveBeenCalledTimes(2);
    // A segunda página pede-se a partir da última issue lida (não pelo `Link`)
    expect(fetchPage.mock.calls[0][0]).toEqual({ since: null, page: 1 });
    expect(fetchPage.mock.calls[1][0]).toEqual({
      since: new Date(start + 99_000).toISOString(),
      page: 1,
    });
    const finish = repo.finishIssueSync.mock.calls[0] as unknown as [
      string,
      { syncedAt: Date | null; backfill: unknown },
    ];
    expect(finish[1].syncedAt).toBeInstanceOf(Date);
    expect(finish[1].backfill).toBeNull();
  });

  it('no limite de páginas guarda onde ia e não marca a leitura como feita', async () => {
    const start = Date.parse('2026-03-01T00:00:00Z');
    let call = 0;
    const fetchPage: FetchIssuesPage = async () =>
      fullPage(call * 100 + 1, start + call++ * 100_000);
    const repo = fakeRepository();

    await syncRepositoryIssues(target(), asRepo(repo), {
      fetchPage,
      maxPages: 3,
    });

    expect(repo.saveIssues).toHaveBeenCalledTimes(3);
    const finish = repo.finishIssueSync.mock.calls[0] as unknown as [
      string,
      {
        syncedAt: Date | null;
        backfill: { since: string; page: number; startedAt: string };
      },
    ];
    expect(finish[1].syncedAt).toBeNull();
    expect(finish[1].backfill.since).toBe(
      new Date(start + 200_000 + 99_000).toISOString(),
    );
    expect(finish[1].backfill.page).toBe(1);
  });

  it('continua uma leitura a meio a partir do cursor', async () => {
    const fetchPage = jest.fn<
      ReturnType<FetchIssuesPage>,
      Parameters<FetchIssuesPage>
    >(async () => []);
    const repo = fakeRepository();

    await syncRepositoryIssues(
      target({
        issuesSyncedAt: new Date('2026-01-01T00:00:00Z'),
        cursors: {
          workflowsPolledAt: 'x',
          issuesBackfill: {
            since: '2026-02-01T00:00:00Z',
            page: 2,
            startedAt: '2026-02-05T00:00:00Z',
          },
        },
      }),
      asRepo(repo),
      { fetchPage },
    );

    expect(fetchPage.mock.calls[0][0]).toEqual({
      since: '2026-02-01T00:00:00Z',
      page: 2,
    });
    const finish = repo.finishIssueSync.mock.calls[0] as unknown as [
      string,
      { syncedAt: Date | null; backfill: unknown },
    ];
    expect(finish[1].backfill).toBeNull();
    expect(finish[1].syncedAt).toBeInstanceOf(Date);
  });

  it('uma página inteira com a mesma hora avança a página em vez do since', async () => {
    const same = Array.from({ length: 100 }, (_, index) =>
      raw(index + 1, '2026-03-01T00:00:00Z'),
    );
    const pages = [same, same, []];
    const fetchPage = jest.fn<
      ReturnType<FetchIssuesPage>,
      Parameters<FetchIssuesPage>
    >(async () => pages.shift() ?? []);

    await syncRepositoryIssues(target(), asRepo(fakeRepository()), {
      fetchPage,
    });

    expect(fetchPage.mock.calls[1][0]).toEqual({
      since: '2026-03-01T00:00:00Z',
      page: 1,
    });
    expect(fetchPage.mock.calls[2][0]).toEqual({
      since: '2026-03-01T00:00:00Z',
      page: 2,
    });
  });

  it('não reescreve uma issue que cá já está igual ou mais recente', async () => {
    const fetchPage: FetchIssuesPage = async () => [
      raw(1, '2026-03-01T10:00:00Z'),
      raw(2, '2026-03-01T10:00:00Z'),
      raw(3, '2026-03-01T10:00:00Z'),
    ];
    const repo = fakeRepository([
      // Uma escrita de volta gravou o `updated_at` mais recente do GitHub
      { number: 1, updatedAtGithub: new Date('2026-03-01T11:00:00Z') },
      { number: 2, updatedAtGithub: new Date('2026-03-01T10:00:00Z') },
      { number: 3, updatedAtGithub: new Date('2026-03-01T09:00:00Z') },
    ]);

    await syncRepositoryIssues(target(), asRepo(repo), { fetchPage });

    const saved = (
      repo.saveIssues.mock.calls[0] as unknown as [
        string,
        string,
        { row: { number: number }; id?: string }[],
      ]
    )[2];
    expect(saved.map((item) => item.row.number)).toEqual([3]);
    expect(saved[0].id).toBe('id-3');
  });
});

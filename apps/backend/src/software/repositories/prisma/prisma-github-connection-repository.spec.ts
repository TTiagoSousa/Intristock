/* eslint-disable @typescript-eslint/require-await -- as falsificações dos repositórios */
import { PrismaService } from 'src/prisma/prisma.service';
import { GithubIssueRow } from '../github-repository';
import { PrismaGithubConnectionRepository } from './prisma-github-connection-repository';

const row = (updatedAt: string): GithubIssueRow => ({
  githubId: BigInt(1),
  number: 1,
  kind: 'issue',
  title: 'Issue',
  body: '',
  state: 'open',
  draft: false,
  mergedAt: null,
  labels: [],
  author: null,
  assignees: [],
  comments: 0,
  url: 'https://github.com/o/r/issues/1',
  openedAt: new Date('2026-01-01T00:00:00Z'),
  updatedAtGithub: new Date(updatedAt),
  closedAt: null,
});

describe('PrismaGithubConnectionRepository.saveIssues', () => {
  it('só atualiza uma linha guardada mais antiga do que o GitHub diz', async () => {
    const updateMany = jest.fn((args: unknown) => args);
    const create = jest.fn((args: unknown) => args);
    const prisma = {
      githubIssue: { updateMany, create },
      $transaction: jest.fn(async (ops: unknown[]) => ops),
    } as unknown as PrismaService;
    const repository = new PrismaGithubConnectionRepository(prisma);
    const syncedAt = new Date('2026-03-01T12:00:00Z');

    await repository.saveIssues(
      'repo',
      'co',
      [
        { row: row('2026-03-01T10:00:00Z'), id: 'i1' },
        { row: row('2026-03-01T10:00:00Z') },
      ],
      syncedAt,
    );

    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'i1',
          updatedAtGithub: { lt: new Date('2026-03-01T10:00:00Z') },
        },
      }),
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
});

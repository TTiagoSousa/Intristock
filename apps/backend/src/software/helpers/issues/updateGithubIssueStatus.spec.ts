/* eslint-disable @typescript-eslint/require-await -- as falsificações dos repositórios */
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { GithubError } from '../github/githubClient';
import { updateGithubIssueStatus } from './updateGithubIssueStatus';

jest.mock('../github/githubTokenOf', () => ({ githubTokenOf: () => 'token' }));

const companyRepository = {
  findById: jest.fn(async () => ({
    id: 'co',
    name: 'Co',
    status: 'active',
    createdById: 'u1',
  })),
  isModuleActive: jest.fn(async () => true),
} as unknown as PrismaCompanyRepository;

const fakeRepository = () => ({
  findIssue: jest.fn(async () => ({
    id: 'i1',
    companyId: 'co',
    kind: 'issue',
    state: 'open',
    status: 'todo',
    number: 7,
    repository: {
      fullName: 'o/r',
      connection: { id: 'conn', canWriteIssues: true },
    },
  })),
  updateIssue: jest.fn(async (_id: string, data: object) => ({
    id: 'i1',
    ...data,
  })),
  updateConnection: jest.fn(async () => undefined),
  markIssueDeleted: jest.fn(async () => undefined),
});

const run = (repo: ReturnType<typeof fakeRepository>, patch: jest.Mock) =>
  updateGithubIssueStatus(
    'u1',
    'co',
    'i1',
    'done',
    repo as unknown as PrismaGithubConnectionRepository,
    companyRepository,
    patch,
  );

describe('updateGithubIssueStatus', () => {
  it('grava o updated_at que o GitHub devolve', async () => {
    const repo = fakeRepository();
    const patch = jest.fn(async () => ({
      state: 'closed',
      closed_at: '2026-03-01T10:00:00Z',
      updated_at: '2026-03-01T10:00:01Z',
    }));
    const result = await run(repo, patch);
    expect(result.github).toBe('updated');
    expect(repo.updateIssue).toHaveBeenCalledWith(
      'i1',
      expect.objectContaining({
        state: 'closed',
        updatedAtGithub: new Date('2026-03-01T10:00:01Z'),
      }),
    );
  });

  it('um 404 marca a issue como apagada e não tira a escrita à chave', async () => {
    const repo = fakeRepository();
    const patch = jest.fn(async () => {
      throw new GithubError('não encontrou', 404);
    });
    const result = await run(repo, patch);
    expect(result.github).toBe('missing');
    expect(result.issue).toBeNull();
    expect(repo.markIssueDeleted).toHaveBeenCalledWith('i1');
    expect(repo.updateConnection).not.toHaveBeenCalled();
    expect(repo.updateIssue).not.toHaveBeenCalled();
  });

  it.each([401, 403])(
    'um %i tira a escrita à chave e fica só cá',
    async (status) => {
      const repo = fakeRepository();
      const patch = jest.fn(async () => {
        throw new GithubError('recusou', status);
      });
      const result = await run(repo, patch);
      expect(result.github).toBe('failed');
      expect(repo.updateConnection).toHaveBeenCalledWith('conn', {
        canWriteIssues: false,
      });
      expect(repo.updateIssue).toHaveBeenCalled();
    },
  );

  it('o limite de pedidos não tira a escrita à chave', async () => {
    const repo = fakeRepository();
    const patch = jest.fn(async () => {
      throw new GithubError('limitou', 403, true);
    });
    const result = await run(repo, patch);
    expect(result.github).toBe('failed');
    expect(repo.updateConnection).not.toHaveBeenCalled();
  });
});

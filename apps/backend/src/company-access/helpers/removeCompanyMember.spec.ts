/* eslint-disable @typescript-eslint/require-await -- as falsificações dos repositórios */
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyAccessRepository } from '../repositories/prisma/prisma-company-access-repository';
import { removeCompanyMember } from './removeCompanyMember';

jest.mock('src/company/helpers/assertCompanyAccess', () => ({
  assertCompanyAccess: jest.fn(async () => ({ id: 'co' })),
}));

const history = (total: number) => ({
  pays: total,
  contracts: 0,
  documents: 0,
  payments: 0,
});

const repoWith = (member: object | null, historyCount: number) => {
  const repo = {
    findMemberById: jest.fn(async () => member),
    countMemberHistory: jest.fn(async () => history(historyCount)),
    cancelOpenProposals: jest.fn(async () => 0),
    updateMember: jest.fn(async () => member),
    deleteMember: jest.fn(async () => undefined),
    removeWorkAccess: jest.fn(async () => ({
      projects: 1,
      pins: 1,
      workflows: 1,
      unassigned: 2,
    })),
  };
  return repo;
};
const run = (repo: ReturnType<typeof repoWith>) =>
  removeCompanyMember(
    'boss',
    'co',
    'm1',
    { recordAudit: jest.fn() } as unknown as PrismaCompanyRepository,
    repo as unknown as PrismaCompanyAccessRepository,
  );

describe('removeCompanyMember', () => {
  it('sem histórico sai de vez e leva os projetos, os fixados e os workflows', async () => {
    const repo = repoWith({ id: 'm1', userId: 'u2' }, 0);
    await run(repo);
    expect(repo.removeWorkAccess).toHaveBeenCalledWith('co', 'u2', 'boss');
    expect(repo.deleteMember).toHaveBeenCalledWith('m1');
  });

  it('com histórico perde a conta e também os projetos e os workflows', async () => {
    const repo = repoWith({ id: 'm1', userId: 'u2' }, 1);
    await run(repo);
    expect(repo.removeWorkAccess).toHaveBeenCalledWith('co', 'u2', 'boss');
    expect(repo.updateMember).toHaveBeenCalledWith(
      'm1',
      expect.objectContaining({ userId: null }),
    );
  });

  it('um membro sem conta não tem projetos a tirar', async () => {
    const repo = repoWith({ id: 'm1', userId: null }, 0);
    await run(repo);
    expect(repo.removeWorkAccess).not.toHaveBeenCalled();
    expect(repo.deleteMember).toHaveBeenCalled();
  });
});

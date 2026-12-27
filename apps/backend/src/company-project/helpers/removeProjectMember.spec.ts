/* eslint-disable @typescript-eslint/require-await -- as falsificações dos repositórios */
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { removeProjectMember } from './removeProjectMember';

jest.mock('./assertProjectAccess', () => ({
  assertProjectAccess: jest.fn(async () => ({ role: 'admin' })),
}));

const repoWith = (member: object, admins = 2) => {
  const removeMember = jest.fn(async () => 3);
  const repo = {
    findMemberById: jest.fn(async () => member),
    countAdmins: jest.fn(async () => admins),
    removeMember,
  } as unknown as PrismaCompanyProjectRepository;
  return { repo, removeMember };
};

describe('removeProjectMember', () => {
  it('tira-o e deixa as tarefas dele sem responsável (quem tirou fica no histórico)', async () => {
    const { repo, removeMember } = repoWith({
      id: 'm1',
      projectId: 'p1',
      role: 'member',
    });
    const result = await removeProjectMember(
      'admin',
      'co',
      'p1',
      'm1',
      {} as PrismaCompanyRepository,
      repo,
    );
    expect(removeMember).toHaveBeenCalledWith('m1', 'admin');
    expect(result).toEqual({ id: 'm1', unassigned: 3 });
  });

  it('o último admin não sai', async () => {
    const { repo, removeMember } = repoWith(
      { id: 'm1', projectId: 'p1', role: 'admin' },
      1,
    );
    await expect(
      removeProjectMember(
        'admin',
        'co',
        'p1',
        'm1',
        {} as PrismaCompanyRepository,
        repo,
      ),
    ).rejects.toThrow('admin');
    expect(removeMember).not.toHaveBeenCalled();
  });
});

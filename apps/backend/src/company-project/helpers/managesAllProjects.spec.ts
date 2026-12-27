/* eslint-disable @typescript-eslint/require-await -- as falsificações dos repositórios */
import { Company } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { managesAllProjects } from './managesAllProjects';

const company = { id: 'co', createdById: 'owner' } as Company;
const repoWith = (member: object | null) =>
  ({
    findMember: jest.fn(async () => member),
  }) as unknown as PrismaCompanyRepository;

describe('managesAllProjects', () => {
  it('o dono gere todos', async () => {
    expect(await managesAllProjects(company, 'owner', repoWith(null))).toBe(
      true,
    );
  });

  it('um membro ativo com projects.manage no cargo gere todos', async () => {
    const member = {
      status: 'active',
      extraPermissions: [],
      deniedPermissions: [],
      role: { permissions: ['projects.view', 'projects.manage'] },
    };
    expect(await managesAllProjects(company, 'u2', repoWith(member))).toBe(
      true,
    );
  });

  it('sem a permissão (ou tirada, ou num convite) não', async () => {
    const base = {
      extraPermissions: [],
      role: { permissions: ['projects.view', 'projects.manage'] },
    };
    expect(
      await managesAllProjects(
        company,
        'u2',
        repoWith({
          ...base,
          status: 'active',
          deniedPermissions: ['projects.manage'],
        }),
      ),
    ).toBe(false);
    expect(
      await managesAllProjects(
        company,
        'u2',
        repoWith({ ...base, status: 'invited', deniedPermissions: [] }),
      ),
    ).toBe(false);
    expect(await managesAllProjects(company, 'u2', repoWith(null))).toBe(false);
  });
});

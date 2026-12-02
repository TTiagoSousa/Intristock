import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { COMPANY_PERMISSIONS, CompanyPermission } from 'src/company/permissions/companyPermissions';
import { assertCanGrant } from './assertCanGrant';
import { CompanyAccess, getMyCompanyAccess } from './getMyCompanyAccess';

const access = (owner: boolean, permissions: CompanyPermission[] = []): CompanyAccess => ({
  owner,
  roleName: owner ? null : 'Cargo',
  permissions,
});

describe('assertCanGrant', () => {
  it.each<[string, CompanyAccess, string[], boolean]>([
    ['o dono dá tudo', access(true), [...COMPANY_PERMISSIONS], true],
    ['o dono dá até o que não existe (não lhe cabe validar)', access(true), ['foo.bar'], true],
    ['dar nada passa sempre', access(false), [], true],
    ['dá o que tem', access(false, ['members.manage', 'payments.view']), ['payments.view'], true],
    ['dá tudo o que tem', access(false, ['members.manage', 'payments.view']), ['members.manage', 'payments.view'], true],
    ['não dá o que não tem', access(false, ['members.manage']), ['payments.view'], false],
    ['uma a mais chega para recusar', access(false, ['members.manage', 'payments.view']), ['payments.view', 'salaries.manage'], false],
    ['sem permissões, não dá nada', access(false), ['payments.view'], false],
  ])('%s', (_label, who, permissions, allowed) => {
    if (allowed) expect(() => assertCanGrant(who, permissions)).not.toThrow();
    else expect(() => assertCanGrant(who, permissions)).toThrow(ForbiddenException);
  });

  it('diz quais faltam', () => {
    expect(() => assertCanGrant(access(false, ['payments.view']), ['payments.view', 'stock.view', 'items.view'])).toThrow(
      /stock\.view, items\.view/,
    );
  });
});

describe('getMyCompanyAccess', () => {
  const repo = (company: object | null, member: object | null = null) =>
    ({ findById: jest.fn(async () => company), findMember: jest.fn(async () => member) }) as never;
  const company = (status = 'active') => ({ id: 'co', status, createdById: 'owner' });
  const activeMember = (permissions: string[], extra: string[] = [], denied: string[] = []) => ({
    status: 'active',
    role: { name: 'Contabilista', permissions },
    extraPermissions: extra,
    deniedPermissions: denied,
  });

  it('o dono pode tudo', async () => {
    expect(await getMyCompanyAccess('owner', 'co', repo(company()))).toEqual({
      owner: true,
      roleName: null,
      permissions: [...COMPANY_PERMISSIONS],
    });
  });

  it('um membro: o cargo mais os ajustes', async () => {
    const result = await getMyCompanyAccess(
      'u1',
      'co',
      repo(company(), activeMember(['payments.view', 'payments.delete'], ['stock.view'], ['payments.delete'])),
    );
    expect(result).toEqual({ owner: false, roleName: 'Contabilista', permissions: ['payments.view', 'stock.view'] });
  });

  it('sem cargo: sem permissões e sem nome', async () => {
    const result = await getMyCompanyAccess(
      'u1',
      'co',
      repo(company(), { status: 'active', role: null, extraPermissions: [], deniedPermissions: [] }),
    );
    expect(result).toEqual({ owner: false, roleName: null, permissions: [] });
  });

  it('empresa apagada, inexistente, não membro ou convite por aceitar: 404', async () => {
    await expect(getMyCompanyAccess('owner', 'co', repo(company('deleted')))).rejects.toThrow(NotFoundException);
    await expect(getMyCompanyAccess('u1', 'co', repo(null))).rejects.toThrow(NotFoundException);
    await expect(getMyCompanyAccess('u1', 'co', repo(company(), null))).rejects.toThrow(NotFoundException);
    for (const status of ['invited', 'declined']) {
      await expect(
        getMyCompanyAccess('u1', 'co', repo(company(), { ...activeMember(['payments.view']), status })),
      ).rejects.toThrow(NotFoundException);
    }
  });
});

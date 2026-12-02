import {
  COMPANY_PERMISSIONS,
  isCompanyPermission,
  isWritePermission,
  resolveMemberPermissions,
} from './companyPermissions';

const member = (role: string[] | null, extra: string[] = [], denied: string[] = []) => ({
  role: role ? { permissions: role } : null,
  extraPermissions: extra,
  deniedPermissions: denied,
});

describe('resolveMemberPermissions', () => {
  it.each([
    ['sem cargo nem ajustes: nada', member(null), []],
    ['só o cargo', member(['payments.view', 'payments.create']), ['payments.view', 'payments.create']],
    ['sem cargo, só os extra', member(null, ['stock.view']), ['stock.view']],
    ['cargo + extra', member(['payments.view'], ['stock.view']), ['payments.view', 'stock.view']],
    ['cargo − tiradas', member(['payments.view', 'payments.delete'], [], ['payments.delete']), ['payments.view']],
    ['a tirada ganha à extra', member(null, ['salaries.view'], ['salaries.view']), []],
    ['repetidas contam uma vez', member(['items.view'], ['items.view']), ['items.view']],
    ['uma que já não existe no código não conta', member(['payments.view', 'payments.approve', 'foo']), ['payments.view']],
    ['tirar uma que não tem não faz nada', member(['items.view'], [], ['items.delete']), ['items.view']],
  ])('%s', (_label, input, expected) => {
    expect(resolveMemberPermissions(input)).toEqual(expected);
  });

  it('pela ordem da lista do código, não pela do cargo', () => {
    expect(resolveMemberPermissions(member(['stock.view', 'settings.view']))).toEqual(['settings.view', 'stock.view']);
  });
});

describe('isWritePermission', () => {
  it('ver lê; o data.personal também só lê; o resto grava', () => {
    expect(isWritePermission('payments.view')).toBe(false);
    expect(isWritePermission('data.personal')).toBe(false);
    expect(isWritePermission('payments.create')).toBe(true);
    expect(isWritePermission('leads.work')).toBe(true);
    expect(isWritePermission('salaries.manage')).toBe(true);
  });
});

describe('COMPANY_PERMISSIONS', () => {
  it('cada uma é área.ação e reconhece-se', () => {
    for (const permission of COMPANY_PERMISSIONS) {
      expect(permission).toMatch(/^[a-z]+\.[a-z]+$/);
      expect(isCompanyPermission(permission)).toBe(true);
    }
    expect(isCompanyPermission('payments.approve')).toBe(false);
    expect(new Set(COMPANY_PERMISSIONS).size).toBe(COMPANY_PERMISSIONS.length);
  });
});

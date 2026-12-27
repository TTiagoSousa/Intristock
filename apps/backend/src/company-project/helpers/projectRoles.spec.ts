import {
  projectRoleSource,
  resolveProjectRole,
  roleAllows,
} from './projectRoles';

describe('resolveProjectRole', () => {
  it('o dono da empresa é sempre admin', () => {
    expect(resolveProjectRole(true, null)).toBe('admin');
    expect(resolveProjectRole(true, 'viewer')).toBe('admin');
  });

  it('os outros têm o papel da lista ou nenhum', () => {
    expect(resolveProjectRole(false, 'member')).toBe('member');
    expect(resolveProjectRole(false, 'viewer')).toBe('viewer');
    expect(resolveProjectRole(false, null)).toBeNull();
    expect(resolveProjectRole(false, 'owner')).toBeNull();
  });
});

describe('projects.manage', () => {
  it('quem gere os projetos é admin em todos, mesmo fora da lista', () => {
    expect(resolveProjectRole(false, null, true)).toBe('admin');
    expect(resolveProjectRole(false, 'viewer', true)).toBe('admin');
    expect(roleAllows(resolveProjectRole(false, null, true), 'admin')).toBe(
      true,
    );
  });

  it('diz de onde vem o papel', () => {
    expect(projectRoleSource(true, null, true)).toBe('owner');
    expect(projectRoleSource(false, null, true)).toBe('manager');
    expect(projectRoleSource(false, 'member', true)).toBe('manager');
    expect(projectRoleSource(false, 'member', false)).toBe('member');
    expect(projectRoleSource(false, null, false)).toBeNull();
  });
});

describe('roleAllows', () => {
  it('admin > member > viewer', () => {
    expect(roleAllows('admin', 'admin')).toBe(true);
    expect(roleAllows('member', 'admin')).toBe(false);
    expect(roleAllows('member', 'edit')).toBe(true);
    expect(roleAllows('viewer', 'edit')).toBe(false);
    expect(roleAllows('viewer', 'view')).toBe(true);
  });

  it('sem papel não passa', () => {
    expect(roleAllows(null, 'view')).toBe(false);
  });
});

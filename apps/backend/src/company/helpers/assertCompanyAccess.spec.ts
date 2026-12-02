import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { assertCompanyAccess, CompanyAccessPermission } from './assertCompanyAccess';

type FakeMember = { status: string; role: { permissions: string[] } | null; extraPermissions: string[]; deniedPermissions: string[] };

const setup = (options: { status?: string; member?: FakeMember | null; moduleActive?: boolean; exists?: boolean } = {}) => {
  const company = { id: 'co', name: 'Empresa', status: options.status ?? 'active', createdById: 'owner' };
  return {
    findById: jest.fn(async () => (options.exists === false ? null : company)),
    findMember: jest.fn(async () => options.member ?? null),
    isModuleActive: jest.fn(async () => options.moduleActive ?? true),
  };
};

const member = (permissions: string[] | null, extra: string[] = [], denied: string[] = [], status = 'active'): FakeMember => ({
  status,
  role: permissions ? { permissions } : null,
  extraPermissions: extra,
  deniedPermissions: denied,
});

const check = (repo: ReturnType<typeof setup>, userId: string, permission: CompanyAccessPermission, module?: string) =>
  assertCompanyAccess(userId, 'co', repo as never, { notYours: 'Não é tua', permission, module });

describe('assertCompanyAccess', () => {
  it('uma empresa que não existe ou apagada responde 404, também ao dono', async () => {
    await expect(check(setup({ exists: false }), 'owner', 'member')).rejects.toThrow(NotFoundException);
    await expect(check(setup({ status: 'deleted' }), 'owner', 'member')).rejects.toThrow(NotFoundException);
  });

  it('o dono pode tudo, também o que é só do dono', async () => {
    const repo = setup();
    for (const permission of ['owner', 'member', 'salaries.manage', ['payments.view']] as CompanyAccessPermission[]) {
      await expect(check(repo, 'owner', permission)).resolves.toMatchObject({ id: 'co' });
    }
    expect(repo.findMember).not.toHaveBeenCalled();
  });

  it('um módulo desligado fecha a rota a todos, ao dono também', async () => {
    const repo = setup({ moduleActive: false, member: member(['trading.view']) });
    await expect(check(repo, 'owner', 'trading.view', 'trading')).rejects.toThrow(ForbiddenException);
    await expect(check(repo, 'u1', 'trading.view', 'trading')).rejects.toThrow(ForbiddenException);
    expect(repo.isModuleActive).toHaveBeenCalledWith('co', 'trading');
  });

  it('quem não é membro, ou só convidado ou recusou, não passa', async () => {
    await expect(check(setup(), 'u1', 'member')).rejects.toThrow('Não é tua');
    await expect(check(setup({ member: member(['payments.view'], [], [], 'invited') }), 'u1', 'payments.view')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(check(setup({ member: member(['payments.view'], [], [], 'declined') }), 'u1', 'member')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('um membro sem cargo só passa no que é de qualquer membro', async () => {
    const repo = setup({ member: member(null) });
    await expect(check(repo, 'u1', 'member')).resolves.toBeDefined();
    await expect(check(repo, 'u1', 'payments.view')).rejects.toThrow(ForbiddenException);
  });

  it('o que é só do dono, nunca a um membro', async () => {
    const repo = setup({ member: member(['settings.edit', 'members.manage']) });
    await expect(check(repo, 'u1', 'owner')).rejects.toThrow(ForbiddenException);
  });

  it('uma permissão: o cargo mais os extra menos as tiradas', async () => {
    const repo = setup({ member: member(['payments.view', 'payments.delete'], ['stock.view'], ['payments.delete']) });
    await expect(check(repo, 'u1', 'payments.view')).resolves.toBeDefined();
    await expect(check(repo, 'u1', 'stock.view')).resolves.toBeDefined();
    await expect(check(repo, 'u1', 'payments.delete')).rejects.toThrow(ForbiddenException);
    await expect(check(repo, 'u1', 'payments.create')).rejects.toThrow(ForbiddenException);
  });

  it('uma lista: basta uma', async () => {
    const repo = setup({ member: member(['payments.create']) });
    await expect(check(repo, 'u1', ['suppliers.view', 'payments.create'])).resolves.toBeDefined();
    await expect(check(repo, 'u1', ['suppliers.view', 'items.view'])).rejects.toThrow(ForbiddenException);
  });

  it('numa empresa desativada lê-se, mas não se grava (nem o dono)', async () => {
    const repo = setup({ status: 'inactive', member: member(['payments.view', 'payments.create', 'data.personal']) });
    await expect(check(repo, 'u1', 'payments.view')).resolves.toBeDefined();
    await expect(check(repo, 'u1', 'data.personal')).resolves.toBeDefined();
    await expect(check(repo, 'u1', 'member')).resolves.toBeDefined();
    await expect(check(repo, 'u1', 'payments.create')).rejects.toThrow(BadRequestException);
    await expect(check(repo, 'owner', 'payments.create')).rejects.toThrow(BadRequestException);
    // Mudar o estado é do dono e tem de funcionar numa desativada (é como se reativa)
    await expect(check(repo, 'owner', 'owner')).resolves.toBeDefined();
  });
});

import { CompanyMember, CompanyRole } from 'src/generated/prisma/client/client';

const list = (values: string[] | null | undefined) => [...(values ?? [])].sort().join(', ');

/**
 * Os campos de um membro que entram no registo de alterações: o cargo, as permissões (em texto,
 * porque o registo só guarda valores simples) e os dados que não identificam a pessoa — o NIF, a
 * Segurança Social, o CC, a morada e o IBAN nunca entram.
 */
export function memberAuditFields(member: CompanyMember): Record<string, unknown> {
  return {
    name: member.name,
    email: member.email,
    jobTitle: member.jobTitle,
    userId: member.userId,
    roleId: member.roleId,
    status: member.status,
    extraPermissions: list(member.extraPermissions),
    deniedPermissions: list(member.deniedPermissions),
    currencyId: member.currencyId,
    bankAccountId: member.bankAccountId,
  };
}

export const memberAuditLabel = (member: CompanyMember) => member.name || member.email || null;

/** Os campos de um cargo no registo (as permissões em texto). */
export function roleAuditFields(role: CompanyRole): Record<string, unknown> {
  return { name: role.name, description: role.description, permissions: list(role.permissions) };
}

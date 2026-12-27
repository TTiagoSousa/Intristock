import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { FindCompanyAuditQueryDto } from '../dto/find-company-audit-query.dto';
import {
  CompanyAuditRow,
  PrismaCompanyAuditRepository,
} from '../repositories/prisma/prisma-company-audit-repository';
import { AUDIT_PAGE_SIZE, auditPermission, auditWhere } from './auditFilters';

export const auditView = (row: CompanyAuditRow) => ({
  id: row.id,
  entity: row.entity,
  entityId: row.entityId,
  action: row.action,
  label: row.label,
  changes: (row.changes ?? {}) as Record<string, [unknown, unknown]>,
  createdAt: row.createdAt,
  user: row.user ? { id: row.user.id, name: row.user.fullName } : null,
});

/** Uma página do registo de alterações, o total e quem aparece nele com os mesmos filtros. */
export async function findCompanyAudit(
  userId: string,
  companyId: string,
  query: FindCompanyAuditQueryDto,
  companyRepository: PrismaCompanyRepository,
  auditRepository: PrismaCompanyAuditRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours:
      'Não podes ver o registo de alterações de uma empresa que não é tua',
    permission: auditPermission(query),
  });
  const page = query.page ?? 1;
  const [{ items, total }, users] = await Promise.all([
    auditRepository.findPage(
      auditWhere(companyId, query),
      (page - 1) * AUDIT_PAGE_SIZE,
      AUDIT_PAGE_SIZE,
    ),
    auditRepository.findUsers(auditWhere(companyId, query, false)),
  ]);
  return {
    items: items.map(auditView),
    total,
    page,
    take: AUDIT_PAGE_SIZE,
    users,
  };
}

import { Prisma } from 'src/generated/prisma/client/client';
import { CompanyAccessPermission } from 'src/company/helpers/assertCompanyAccess';
import { CompanyPermission } from 'src/company/permissions/companyPermissions';
import { FindCompanyAuditQueryDto } from '../dto/find-company-audit-query.dto';

export const AUDIT_PAGE_SIZE = 20;
// O CSV para aqui: o registo de anos de uma empresa grande não cabe num pedido
export const AUDIT_EXPORT_LIMIT = 50_000;

// Quem vê um registo também vê o histórico dele, sem precisar do `audit.view`
const ENTITY_VIEW: Record<string, CompanyPermission> = {
  payment: 'payments.view',
  supplier: 'suppliers.view',
};

/** A permissão que o pedido precisa: `audit.view`, ou a da área num histórico de um registo. */
export const auditPermission = (
  query: Pick<FindCompanyAuditQueryDto, 'entity' | 'entityId'>,
): CompanyAccessPermission => {
  const own =
    query.entity && query.entityId ? ENTITY_VIEW[query.entity] : undefined;
  return own ? ['audit.view', own] : 'audit.view';
};

const nextDay = (day: string) => {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date;
};

/** Os filtros → o `where` do Prisma (os dias em UTC; o `to` inclusive). `withUser` falso: sem o filtro de quem. */
export const auditWhere = (
  companyId: string,
  query: FindCompanyAuditQueryDto,
  withUser = true,
): Prisma.CompanyAuditEventWhereInput => {
  const where: Prisma.CompanyAuditEventWhereInput = { companyId };
  if (query.entity) where.entity = query.entity;
  if (query.entityId) where.entityId = query.entityId;
  if (withUser && query.userId) where.userId = query.userId;
  if (query.from || query.to) {
    where.createdAt = {
      ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
      ...(query.to ? { lt: nextDay(query.to) } : {}),
    };
  }
  return where;
};

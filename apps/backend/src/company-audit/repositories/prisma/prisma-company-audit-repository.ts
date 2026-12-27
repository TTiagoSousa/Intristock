import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';

const eventSelect = {
  id: true,
  entity: true,
  entityId: true,
  action: true,
  label: true,
  changes: true,
  createdAt: true,
  user: { select: { id: true, fullName: true } },
} as const;

export type CompanyAuditRow = Prisma.CompanyAuditEventGetPayload<{
  select: typeof eventSelect;
}>;

/** O lado de leitura do registo de alterações (as escritas são do `recordCompanyAudit`). */
@Injectable()
export class PrismaCompanyAuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(
    where: Prisma.CompanyAuditEventWhereInput,
    skip: number,
    take: number,
  ) {
    const [items, total] = await this.prisma.$transaction([
      this.prisma.companyAuditEvent.findMany({
        where,
        select: eventSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take,
      }),
      this.prisma.companyAuditEvent.count({ where }),
    ]);
    return { items, total };
  }

  findMany(where: Prisma.CompanyAuditEventWhereInput, take: number) {
    return this.prisma.companyAuditEvent.findMany({
      where,
      select: eventSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take,
    });
  }

  /** Quem aparece no registo com estes filtros (para o filtro de quem mudou). */
  async findUsers(where: Prisma.CompanyAuditEventWhereInput) {
    const rows = await this.prisma.companyAuditEvent.findMany({
      where: { ...where, userId: { not: null } },
      distinct: ['userId'],
      select: { user: { select: { id: true, fullName: true } } },
    });
    return rows
      .flatMap((row) =>
        row.user ? [{ id: row.user.id, name: row.user.fullName }] : [],
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}

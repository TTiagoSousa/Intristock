import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Company } from 'src/generated/prisma/client/client';
import {
  CompanyAuditInput,
  recordCompanyAudit,
} from 'src/company/helpers/recordCompanyAudit';
import {
  CompanyGroupRepository,
  GroupCompanyRow,
  GroupPaymentRow,
} from '../company-group-repository';

const companySelect = {
  id: true,
  name: true,
  slug: true,
  parentId: true,
  status: true,
  currencyId: true,
  currency: true,
} as const;

@Injectable()
export class PrismaCompanyGroupRepository implements CompanyGroupRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findParentId(companyId: string) {
    const row = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { parentId: true },
    });
    return row ? row.parentId : undefined;
  }

  /** Muda a mãe e grava a mudança no registo de alterações, na mesma transação. */
  setParent(
    companyId: string,
    parentId: string | null,
    audit: Omit<CompanyAuditInput, 'companyId'>,
  ): Promise<Company> {
    return this.prisma.$transaction(async (tx) => {
      const company = await tx.company.update({
        where: { id: companyId },
        data: { parentId },
      });
      await recordCompanyAudit(tx, { ...audit, companyId });
      return company;
    });
  }

  findCompany(companyId: string): Promise<GroupCompanyRow | null> {
    return this.prisma.company.findUnique({
      where: { id: companyId },
      select: companySelect,
    });
  }

  findChildren(parentId: string): Promise<GroupCompanyRow[]> {
    return this.prisma.company.findMany({
      where: { parentId, status: { not: 'deleted' } },
      select: companySelect,
      orderBy: { name: 'asc' },
    });
  }

  /** Os pagamentos concluídos (só pagar e receber) das empresas, com o fornecedor e a plataforma. */
  findGroupPayments(
    companyIds: string[],
    from: Date,
    until: Date,
  ): Promise<GroupPaymentRow[]> {
    return this.prisma.companyPayment.findMany({
      where: {
        companyId: { in: companyIds },
        status: 'completed',
        paymentType: { in: ['pay', 'receive'] },
        paymentDate: { gte: from, lte: until },
      },
      select: {
        companyId: true,
        amount: true,
        exchangeRate: true,
        paymentDate: true,
        paymentType: true,
        supplier: {
          select: { name: true, platform: { select: { name: true } } },
        },
      },
    });
  }
}

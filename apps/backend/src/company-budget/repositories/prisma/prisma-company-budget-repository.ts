import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CompanyBudget } from 'src/generated/prisma/client/client';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';
import {
  BudgetAudit,
  BudgetData,
  CompanyBudgetRepository,
} from '../company-budget-repository';

const snapshot = (row: CompanyBudget) => ({
  name: row.name,
  paymentType: row.paymentType,
  periodStart: row.periodStart.toISOString().slice(0, 10),
  periodEnd: row.periodEnd.toISOString().slice(0, 10),
  scope: row.scope,
  supplierId: row.supplierId,
  supplierGroupId: row.supplierGroupId,
  softwareId: row.softwareId,
  amount: Number(row.amount),
});

@Injectable()
export class PrismaCompanyBudgetRepository implements CompanyBudgetRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(companyId: string) {
    return this.prisma.companyBudget.findMany({
      where: { companyId },
      orderBy: [{ periodStart: 'desc' }, { name: 'asc' }],
    });
  }

  findById(companyId: string, id: string) {
    return this.prisma.companyBudget.findFirst({ where: { id, companyId } });
  }

  /** Os nomes do que os orçamentos apontam (o fornecedor, o grupo, o software). */
  async findScopeNames(companyId: string) {
    const [suppliers, groups, software] = await Promise.all([
      this.prisma.companySupplier.findMany({
        where: { companyId },
        select: { id: true, name: true, slug: true },
      }),
      this.prisma.companySupplierGroup.findMany({
        where: { companyId },
        select: { id: true, name: true },
      }),
      this.prisma.companySoftware.findMany({
        where: { companyId },
        select: { id: true, name: true, slug: true },
      }),
    ]);
    return { suppliers, groups, software };
  }

  async scopeBelongs(
    companyId: string,
    kind: 'supplier' | 'supplier_group' | 'software',
    id: string,
  ) {
    const where = { id, companyId };
    const row =
      kind === 'supplier'
        ? await this.prisma.companySupplier.findFirst({
            where,
            select: { id: true },
          })
        : kind === 'supplier_group'
          ? await this.prisma.companySupplierGroup.findFirst({
              where,
              select: { id: true },
            })
          : await this.prisma.companySoftware.findFirst({
              where,
              select: { id: true },
            });
    return !!row;
  }

  /** Os pagamentos e recebimentos concluídos entre dois dias, com o que os âmbitos precisam. */
  async findPayments(companyId: string, from: Date, until: Date) {
    const rows = await this.prisma.companyPayment.findMany({
      where: {
        companyId,
        status: 'completed',
        paymentType: { in: ['pay', 'receive'] },
        paymentDate: { gte: from, lte: until },
      },
      select: {
        amount: true,
        exchangeRate: true,
        paymentDate: true,
        paymentType: true,
        status: true,
        supplierId: true,
        softwareId: true,
        supplier: { select: { groupId: true } },
      },
    });
    return rows.map((row) => ({
      amount: Number(row.amount),
      exchangeRate: Number(row.exchangeRate),
      paymentDate: row.paymentDate,
      paymentType: row.paymentType,
      status: row.status,
      supplierId: row.supplierId,
      supplierGroupId: row.supplier?.groupId ?? null,
      softwareId: row.softwareId,
    }));
  }

  create(
    companyId: string,
    createdById: string,
    data: BudgetData,
    audit: BudgetAudit,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.companyBudget.create({
        data: { ...data, companyId, createdById },
      });
      await recordCompanyAudit(tx, {
        ...audit,
        entityId: row.id,
        after: snapshot(row),
      });
      return row;
    });
  }

  update(id: string, data: BudgetData, audit: BudgetAudit) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.companyBudget.findUniqueOrThrow({
        where: { id },
      });
      const row = await tx.companyBudget.update({ where: { id }, data });
      await recordCompanyAudit(tx, {
        ...audit,
        entityId: id,
        before: snapshot(before),
        after: snapshot(row),
      });
      return row;
    });
  }

  async delete(id: string, audit: BudgetAudit) {
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.companyBudget.findUniqueOrThrow({
        where: { id },
      });
      await tx.companyBudget.delete({ where: { id } });
      await recordCompanyAudit(tx, {
        ...audit,
        entityId: id,
        before: snapshot(before),
        after: null,
      });
    });
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';
import {
  CompanyRecurringPaymentRepository,
  RecurringAudit,
  RecurringPaymentData,
} from '../company-recurring-payment-repository';

const include = {
  supplier: { select: { id: true, name: true, slug: true, groupId: true } },
  currency: { select: { id: true, shortCode: true, symbol: true, rate: true } },
  software: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.CompanyRecurringPaymentInclude;

const snapshot = (row: {
  name: string;
  paymentType: string;
  supplierId: string | null;
  amount: Prisma.Decimal | number;
  currencyId: string;
  intervalMonths: number;
  dayOfMonth: number;
  startDate: Date;
  endDate: Date | null;
  status: string;
}) => ({
  name: row.name,
  paymentType: row.paymentType,
  supplierId: row.supplierId,
  amount: Number(row.amount),
  currencyId: row.currencyId,
  intervalMonths: row.intervalMonths,
  dayOfMonth: row.dayOfMonth,
  startDate: row.startDate.toISOString().slice(0, 10),
  endDate: row.endDate ? row.endDate.toISOString().slice(0, 10) : null,
  status: row.status,
});

@Injectable()
export class PrismaCompanyRecurringPaymentRepository implements CompanyRecurringPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(companyId: string) {
    return this.prisma.companyRecurringPayment.findMany({
      where: { companyId },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      include,
    });
  }

  findById(companyId: string, id: string) {
    return this.prisma.companyRecurringPayment.findFirst({
      where: { id, companyId },
      include,
    });
  }

  /** Os pagamentos já ligados a cada período (um por período, qualquer estado). */
  findPeriodPayments(recurringIds: string[]) {
    return this.prisma.companyPayment.findMany({
      where: { recurringId: { in: recurringIds } },
      select: {
        id: true,
        recurringId: true,
        recurringPeriod: true,
        status: true,
        paymentDate: true,
      },
    });
  }

  findCurrency(currencyId: string) {
    return this.prisma.currency.findUnique({
      where: { id: currencyId },
      select: { id: true, shortCode: true, symbol: true, rate: true },
    });
  }

  findSupplier(companyId: string, supplierId: string) {
    return this.prisma.companySupplier.findFirst({
      where: { id: supplierId, companyId },
      select: { id: true },
    });
  }

  findBankAccount(companyId: string, id: string) {
    return this.prisma.bankAccount.findFirst({
      where: { id, companyId },
      select: { id: true, currencyId: true },
    });
  }

  findSoftware(companyId: string, softwareId: string) {
    return this.prisma.companySoftware.findFirst({
      where: { id: softwareId, companyId },
      select: { id: true },
    });
  }

  create(
    companyId: string,
    createdById: string,
    data: RecurringPaymentData,
    audit: RecurringAudit,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.companyRecurringPayment.create({
        data: { ...data, companyId, createdById },
        include,
      });
      await recordCompanyAudit(tx, {
        ...audit,
        entityId: row.id,
        after: snapshot(row),
      });
      return row;
    });
  }

  update(
    id: string,
    data: Partial<RecurringPaymentData>,
    audit: RecurringAudit,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.companyRecurringPayment.findUniqueOrThrow({
        where: { id },
      });
      const row = await tx.companyRecurringPayment.update({
        where: { id },
        data,
        include,
      });
      await recordCompanyAudit(tx, {
        ...audit,
        entityId: id,
        before: snapshot(before),
        after: snapshot(row),
      });
      return row;
    });
  }

  /** Apaga: os pagamentos já registados ficam, sem a ligação (`SetNull`). */
  async delete(id: string, audit: RecurringAudit) {
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.companyRecurringPayment.findUniqueOrThrow({
        where: { id },
      });
      await tx.companyRecurringPayment.delete({ where: { id } });
      await recordCompanyAudit(tx, {
        ...audit,
        entityId: id,
        before: snapshot(before),
        after: null,
      });
    });
  }
}

import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { CSV_MAX_ROWS } from 'src/common/csv/toCsv';
import { paymentListQuery } from 'src/company-payment/helpers/paymentListQuery';
import { CompanyPaymentListFilters } from 'src/company-payment/repositories/company-payment-repository';

/** As leituras das exportações que não têm já um repositório que as dê inteiras. */
@Injectable()
export class PrismaCompanyExportRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Os pagamentos com os filtros e a ordem da lista, até `CSV_MAX_ROWS`. */
  findPayments(companyId: string, filters: CompanyPaymentListFilters) {
    const { where, orderBy } = paymentListQuery(companyId, filters);
    return this.prisma.companyPayment.findMany({
      where,
      orderBy,
      take: CSV_MAX_ROWS,
      select: {
        id: true,
        paymentDate: true,
        paymentType: true,
        partyType: true,
        status: true,
        reference: true,
        description: true,
        amount: true,
        exchangeRate: true,
        rateSource: true,
        currency: { select: { shortCode: true } },
        supplier: { select: { name: true } },
        member: {
          select: { name: true, user: { select: { fullName: true } } },
        },
        fromBankAccount: { select: { name: true } },
        toBankAccount: { select: { name: true } },
        software: { select: { name: true } },
        taxes: { select: { taxAmount: true } },
        createdAt: true,
      },
    });
  }

  findCompanyCurrency(companyId: string) {
    return this.prisma.company
      .findUnique({
        where: { id: companyId },
        select: { currency: { select: { shortCode: true } } },
      })
      .then((row) => row?.currency.shortCode ?? '');
  }

  findAssets(companyId: string) {
    return this.prisma.companyAsset.findMany({
      where: { companyId },
      orderBy: [{ acquisitionDate: 'desc' }, { createdAt: 'desc' }],
      take: CSV_MAX_ROWS,
      include: {
        currency: { select: { shortCode: true } },
        item: { select: { name: true } },
      },
    });
  }

  findSuppliers(companyId: string) {
    return this.prisma.companySupplier.findMany({
      where: { companyId },
      orderBy: { name: 'asc' },
      take: CSV_MAX_ROWS,
      select: {
        name: true,
        alias: true,
        type: true,
        taxNumber: true,
        email: true,
        website: true,
        contact: true,
        city: true,
        postalCode: true,
        paymentMethod: true,
        isActive: true,
        group: { select: { name: true } },
        country: { select: { name: true } },
        currency: { select: { shortCode: true } },
        createdAt: true,
      },
    });
  }
}

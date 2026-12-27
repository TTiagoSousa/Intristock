import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyRecurringPaymentRepository } from './repositories/prisma/prisma-company-recurring-payment-repository';
import { CreateRecurringPaymentDto } from './dto/create-recurring-payment.dto';
import { UpdateRecurringPaymentDto } from './dto/update-recurring-payment.dto';
import { createRecurringPayment } from './helpers/createRecurringPayment';
import { updateRecurringPayment } from './helpers/updateRecurringPayment';
import { deleteRecurringPayment } from './helpers/deleteRecurringPayment';
import { findRecurringPayments } from './helpers/findRecurringPayments';
import { findUpcomingRecurringPayments } from './helpers/findUpcomingRecurringPayments';
import { planRecurringByMonth } from './helpers/planRecurringByMonth';
import { recurringPaymentMaps } from './helpers/recurringPaymentMaps';
import { recurringPeriodDate } from './helpers/recurringPeriodDate';

@Injectable()
export class CompanyRecurringPaymentService {
  constructor(
    private readonly repository: PrismaCompanyRecurringPaymentRepository,
    private readonly companyRepository: PrismaCompanyRepository,
  ) {}

  findAll(userId: string, companyId: string) {
    return findRecurringPayments(
      userId,
      companyId,
      this.repository,
      this.companyRepository,
    );
  }

  upcoming(userId: string, companyId: string, months?: number) {
    return findUpcomingRecurringPayments(
      userId,
      companyId,
      months,
      this.repository,
      this.companyRepository,
    );
  }

  create(userId: string, companyId: string, dto: CreateRecurringPaymentDto) {
    return createRecurringPayment(
      userId,
      companyId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  update(
    userId: string,
    companyId: string,
    recurringId: string,
    dto: UpdateRecurringPaymentDto,
  ) {
    return updateRecurringPayment(
      userId,
      companyId,
      recurringId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  remove(userId: string, companyId: string, recurringId: string) {
    return deleteRecurringPayment(
      userId,
      companyId,
      recurringId,
      this.repository,
      this.companyRepository,
    );
  }

  /**
   * O pagamento recorrente e o dia em que vence o período (para o «Registar» de um pagamento:
   * o período tem de ser dele). Sem permissões: quem chama já as viu.
   */
  async findPeriod(companyId: string, recurringId: string, period: string) {
    const recurring = await this.repository.findById(companyId, recurringId);
    if (!recurring) return null;
    return { recurring, date: recurringPeriodDate(recurring, period) };
  }

  /** A previsão por mês para o gráfico dos pagamentos (`planRecurringByMonth`). */
  async plannedByMonth(
    companyId: string,
    companyCurrencyId: string,
    from: Date,
    until: Date,
    options: {
      includeDrafts?: boolean;
      supplierId?: string;
      supplierGroupId?: string;
    },
  ) {
    const rows = await this.repository.findAll(companyId);
    const { paid, drafts } = recurringPaymentMaps(
      await this.repository.findPeriodPayments(rows.map((row) => row.id)),
    );
    const companyCurrency =
      await this.repository.findCurrency(companyCurrencyId);
    const now = new Date();
    return planRecurringByMonth(
      rows.map((row) => ({
        ...row,
        amount: Number(row.amount),
        supplierGroupId: row.supplier?.groupId ?? null,
        currencyRate: row.currency.rate,
      })),
      paid,
      drafts,
      from,
      until,
      new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      ),
      {
        ...options,
        companyCurrencyId,
        companyRate: companyCurrency?.rate ?? null,
      },
    );
  }
}

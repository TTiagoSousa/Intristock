import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyRecurringPaymentRepository } from '../repositories/prisma/prisma-company-recurring-payment-repository';
import { listRecurringPaymentsDue } from './listRecurringPaymentsDue';
import { recurringPaymentMaps } from './recurringPaymentMaps';

// Os meses para trás onde ainda se procuram períodos por pagar (em atraso), como os salários
export const RECURRING_OVERDUE_MONTHS = 2;
export const DEFAULT_RECURRING_UPCOMING_MONTHS = 3;

/**
 * Os pagamentos recorrentes por registar, dos últimos 2 meses (em atraso) até ao fim dos
 * próximos `months` (o atual incluído). Calcula-se ao ler; um período sai quando tem um
 * pagamento concluído. Para a página dos próximos pagamentos (quem vê os pagamentos).
 */
export async function findUpcomingRecurringPayments(
  userId: string,
  companyId: string,
  months: number | undefined,
  repository: PrismaCompanyRecurringPaymentRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver os pagamentos de uma empresa que não é tua',
    permission: ['payments.view', 'budgets.view'],
  });

  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const firstMonth = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - RECURRING_OVERDUE_MONTHS,
      1,
    ),
  );
  const until = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() + (months ?? DEFAULT_RECURRING_UPCOMING_MONTHS),
      0,
    ),
  );

  const rows = await repository.findAll(companyId);
  const { paid, drafts } = recurringPaymentMaps(
    await repository.findPeriodPayments(rows.map((row) => row.id)),
  );

  return listRecurringPaymentsDue(
    rows,
    paid,
    drafts,
    firstMonth,
    until,
    today,
  ).map((due) => ({
    recurringId: due.recurring.id,
    name: due.recurring.name,
    paymentType: due.recurring.paymentType,
    supplier: due.recurring.supplier,
    period: due.period,
    date: due.date,
    overdue: due.overdue,
    draftPaymentId: due.draftPaymentId,
    amount: Number(due.recurring.amount),
    currency: due.recurring.currency,
    fromBankAccountId: due.recurring.fromBankAccountId,
    toBankAccountId: due.recurring.toBankAccountId,
    softwareId: due.recurring.softwareId,
    softwareCategory: due.recurring.softwareCategory,
  }));
}

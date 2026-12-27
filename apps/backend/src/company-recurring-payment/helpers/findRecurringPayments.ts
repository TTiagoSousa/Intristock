import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyRecurringPaymentRepository } from '../repositories/prisma/prisma-company-recurring-payment-repository';
import { presentRecurringPayment } from './presentRecurringPayment';

export async function findRecurringPayments(
  userId: string,
  companyId: string,
  repository: PrismaCompanyRecurringPaymentRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver os pagamentos de uma empresa que não é tua',
    permission: 'budgets.view',
  });
  const rows = await repository.findAll(companyId);
  const payments = await repository.findPeriodPayments(
    rows.map((row) => row.id),
  );
  const now = new Date();
  const today = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return rows.map((row) =>
    presentRecurringPayment(
      row,
      payments.filter((payment) => payment.recurringId === row.id),
      today,
    ),
  );
}

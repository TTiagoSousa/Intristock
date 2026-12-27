import { NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyRecurringPaymentRepository } from '../repositories/prisma/prisma-company-recurring-payment-repository';

/** Apaga o pagamento recorrente; os pagamentos que já se registaram ficam, sem a ligação. */
export async function deleteRecurringPayment(
  userId: string,
  companyId: string,
  recurringId: string,
  repository: PrismaCompanyRecurringPaymentRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes apagar pagamentos de uma empresa que não é tua',
    permission: 'budgets.manage',
  });
  const current = await repository.findById(companyId, recurringId);
  if (!current)
    throw new NotFoundException('Pagamento recorrente não encontrado');
  await repository.delete(recurringId, {
    companyId,
    userId,
    entity: 'recurring_payment',
    action: 'delete',
    label: current.name,
  });
}

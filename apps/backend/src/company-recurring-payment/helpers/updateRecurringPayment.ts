import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyRecurringPaymentRepository } from '../repositories/prisma/prisma-company-recurring-payment-repository';
import { UpdateRecurringPaymentDto } from '../dto/update-recurring-payment.dto';
import { RecurringPaymentData } from '../repositories/company-recurring-payment-repository';
import { assertRecurringRefs } from './assertRecurringRefs';
import { presentRecurringPayment } from './presentRecurringPayment';

/**
 * Edita um pagamento recorrente. Os pagamentos já registados não mudam (são o que se pagou);
 * os próximos calculam-se com as regras novas.
 */
export async function updateRecurringPayment(
  userId: string,
  companyId: string,
  recurringId: string,
  dto: UpdateRecurringPaymentDto,
  repository: PrismaCompanyRecurringPaymentRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes editar pagamentos de uma empresa que não é tua',
      permission: 'budgets.manage',
    },
  );
  const current = await repository.findById(companyId, recurringId);
  if (!current)
    throw new NotFoundException('Pagamento recorrente não encontrado');

  const pick = <K extends keyof RecurringPaymentData>(
    key: K,
    value: RecurringPaymentData[K] | undefined,
  ) =>
    value === undefined
      ? (current[key as keyof typeof current] as RecurringPaymentData[K])
      : value;

  const paymentType = pick('paymentType', dto.paymentType);
  const merged: RecurringPaymentData = {
    name: pick('name', dto.name?.trim()),
    paymentType,
    supplierId: pick('supplierId', dto.supplierId),
    amount: dto.amount ?? Number(current.amount),
    currencyId: pick('currencyId', dto.currencyId),
    fromBankAccountId:
      paymentType === 'pay'
        ? pick('fromBankAccountId', dto.fromBankAccountId)
        : null,
    toBankAccountId:
      paymentType === 'receive'
        ? pick('toBankAccountId', dto.toBankAccountId)
        : null,
    intervalMonths: pick('intervalMonths', dto.intervalMonths),
    dayOfMonth: pick('dayOfMonth', dto.dayOfMonth),
    startDate: dto.startDate ? new Date(dto.startDate) : current.startDate,
    endDate:
      dto.endDate === undefined
        ? current.endDate
        : dto.endDate
          ? new Date(dto.endDate)
          : null,
    softwareId: pick('softwareId', dto.softwareId),
    softwareCategory: pick('softwareCategory', dto.softwareCategory),
    status: pick('status', dto.status),
    notes: dto.notes === undefined ? current.notes : dto.notes?.trim() || null,
  };
  if (!merged.softwareId) merged.softwareCategory = null;
  if (!merged.name) throw new BadRequestException('O nome é obrigatório');
  if (merged.endDate && merged.endDate < merged.startDate) {
    throw new BadRequestException('O fim não pode ser antes do início');
  }
  await assertRecurringRefs(
    companyId,
    company.currencyId,
    {
      ...merged,
      softwareCategory: merged.softwareId
        ? merged.softwareCategory
        : (dto.softwareCategory ?? null),
    },
    repository,
  );

  const row = await repository.update(recurringId, merged, {
    companyId,
    userId,
    entity: 'recurring_payment',
    action: 'update',
    label: merged.name,
  });
  const payments = await repository.findPeriodPayments([recurringId]);
  return presentRecurringPayment(row, payments, new Date());
}

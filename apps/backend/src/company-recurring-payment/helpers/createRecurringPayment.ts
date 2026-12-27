import { BadRequestException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyRecurringPaymentRepository } from '../repositories/prisma/prisma-company-recurring-payment-repository';
import { CreateRecurringPaymentDto } from '../dto/create-recurring-payment.dto';
import { RecurringPaymentData } from '../repositories/company-recurring-payment-repository';
import { assertRecurringRefs } from './assertRecurringRefs';
import { presentRecurringPayment } from './presentRecurringPayment';

export async function createRecurringPayment(
  userId: string,
  companyId: string,
  dto: CreateRecurringPaymentDto,
  repository: PrismaCompanyRecurringPaymentRepository,
  companyRepository: PrismaCompanyRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes registar pagamentos numa empresa que não é tua',
      permission: 'budgets.manage',
    },
  );

  const data: RecurringPaymentData = {
    name: dto.name.trim(),
    paymentType: dto.paymentType,
    supplierId: dto.supplierId ?? null,
    amount: dto.amount,
    currencyId: dto.currencyId ?? company.currencyId,
    fromBankAccountId:
      dto.paymentType === 'pay' ? (dto.fromBankAccountId ?? null) : null,
    toBankAccountId:
      dto.paymentType === 'receive' ? (dto.toBankAccountId ?? null) : null,
    intervalMonths: dto.intervalMonths ?? 1,
    dayOfMonth: dto.dayOfMonth ?? new Date(dto.startDate).getUTCDate(),
    startDate: new Date(dto.startDate),
    endDate: dto.endDate ? new Date(dto.endDate) : null,
    softwareId: dto.softwareId ?? null,
    softwareCategory: dto.softwareId ? (dto.softwareCategory ?? null) : null,
    status: dto.status ?? 'active',
    notes: dto.notes?.trim() || null,
  };
  if (!data.name) throw new BadRequestException('O nome é obrigatório');
  if (data.endDate && data.endDate < data.startDate) {
    throw new BadRequestException('O fim não pode ser antes do início');
  }
  await assertRecurringRefs(
    companyId,
    company.currencyId,
    { ...data, softwareCategory: dto.softwareCategory ?? null },
    repository,
  );

  const row = await repository.create(companyId, userId, data, {
    companyId,
    userId,
    entity: 'recurring_payment',
    action: 'create',
    label: data.name,
  });
  return presentRecurringPayment(row, [], new Date());
}

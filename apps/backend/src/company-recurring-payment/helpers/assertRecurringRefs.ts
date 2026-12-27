import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyRecurringPaymentRepository } from '../repositories/prisma/prisma-company-recurring-payment-repository';

/**
 * O que um pagamento recorrente aponta tem de ser desta empresa (o fornecedor, as contas, o
 * software) e a moeda tem de existir. As contas, como num pagamento, na moeda dele ou na da
 * empresa. A categoria de software só vai com o software.
 */
export async function assertRecurringRefs(
  companyId: string,
  companyCurrencyId: string,
  refs: {
    supplierId: string | null;
    currencyId: string;
    fromBankAccountId: string | null;
    toBankAccountId: string | null;
    softwareId: string | null;
    softwareCategory: string | null;
  },
  repository: PrismaCompanyRecurringPaymentRepository,
) {
  if (
    refs.supplierId &&
    !(await repository.findSupplier(companyId, refs.supplierId))
  ) {
    throw new BadRequestException('O fornecedor não pertence a esta empresa');
  }
  if (!(await repository.findCurrency(refs.currencyId)))
    throw new BadRequestException('Moeda inválida');
  for (const [id, field] of [
    [refs.fromBankAccountId, 'origem'],
    [refs.toBankAccountId, 'destino'],
  ] as const) {
    if (!id) continue;
    const account = await repository.findBankAccount(companyId, id);
    if (!account)
      throw new BadRequestException(
        `A conta bancária de ${field} não pertence a esta empresa`,
      );
    if (
      account.currencyId !== refs.currencyId &&
      account.currencyId !== companyCurrencyId
    ) {
      throw new BadRequestException(
        `A conta bancária de ${field} não está na moeda do pagamento nem na da empresa`,
      );
    }
  }
  if (
    refs.softwareId &&
    !(await repository.findSoftware(companyId, refs.softwareId))
  ) {
    throw new BadRequestException('O software não pertence a esta empresa');
  }
  if (!refs.softwareId && refs.softwareCategory) {
    throw new BadRequestException(
      'A categoria de software só vai com o software',
    );
  }
}

import { CompanyPayment } from 'src/generated/prisma/client/client';

const day = (value: Date | null | undefined) => (value ? value.toISOString().slice(0, 10) : null);

/** Os campos de um pagamento que entram no registo de alterações (a data só com o dia). */
export function paymentAuditFields(payment: CompanyPayment): Record<string, unknown> {
  return {
    paymentType: payment.paymentType,
    partyType: payment.partyType,
    supplierId: payment.supplierId,
    memberId: payment.memberId,
    amount: payment.amount,
    currencyId: payment.currencyId,
    exchangeRate: payment.exchangeRate,
    rateSource: payment.rateSource,
    status: payment.status,
    paymentDate: day(payment.paymentDate),
    description: payment.description,
    reference: payment.reference,
    fromBankAccountId: payment.fromBankAccountId,
    toBankAccountId: payment.toBankAccountId,
  };
}

/** O nome legível de um pagamento no registo: a referência, senão a descrição. */
export const paymentAuditLabel = (payment: CompanyPayment) => payment.reference || payment.description || null;

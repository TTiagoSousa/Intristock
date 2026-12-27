import { ConflictException } from '@nestjs/common';
import {
  PaymentSettledLinks,
  PaymentUnsettle,
} from '../repositories/company-payment-repository';

/**
 * O que se desfaz quando um pagamento concluído passa a rascunho ou a cancelado:
 * o mesmo que o apagar desfaz, para nada continuar a contá-lo como pago.
 *
 * - A liquidação ou o payout do banco de horas saem (com as alocações: as horas
 *   voltam a estar por pagar). Voltar a concluir não os refaz: faz-se nos ecrãs
 *   do banco de horas.
 * - O ganho do payout sai se for de quem desfaz (pagou-se a si próprio); o de
 *   outra pessoa fica com ela, como no apagar.
 * - O ganho de um membro que confirmou o pagamento: o de quem desfaz (pagou-se a
 *   si próprio e entrou sozinho) sai — voltar a concluir põe-no outra vez; o de
 *   outra pessoa é dela e não se lhe tira nada de baixo: recusa-se (409).
 * - A despesa pessoal «da empresa» fica, sem a ligação (como no apagar).
 */
export function planPaymentUnsettle(
  links: PaymentSettledLinks,
  actorId: string,
): PaymentUnsettle {
  if (links.memberIncome && links.memberIncome.userId !== actorId) {
    throw new ConflictException(
      'O membro já confirmou que recebeu este pagamento e ele está nos ganhos dele: só se tira de concluído depois de ele o apagar lá',
    );
  }

  const deleteIncomeIds: string[] = [];
  if (links.memberIncome) deleteIncomeIds.push(links.memberIncome.id);
  if (
    links.payout?.personalIncome &&
    links.payout.personalIncome.userId === actorId
  ) {
    deleteIncomeIds.push(links.payout.personalIncome.id);
  }

  return {
    settlement: links.settlement ?? undefined,
    payout: links.payout
      ? { id: links.payout.id, personId: links.payout.personId }
      : undefined,
    deleteIncomeIds,
    unlinkExpenseId: links.expense?.id,
  };
}

import { PrismaTimeTrackingRepository } from '../repositories/prisma/prisma-time-tracking-repository';
import { allocatePayAmount } from './allocatePayAmount';
import { entryPayValue } from './entryPayValue';
import { payoutCredit } from './payoutCredit';

/**
 * Gasta o que se pagou a mais às pessoas (os pagamentos com mais valor do que as horas que
 * pagavam) nas horas delas que entretanto chegaram, das mais antigas, pela ordem em que se
 * pagaram: num pagamento só de um cliente (um pack passado à pessoa), nas horas desse cliente;
 * senão, em quaisquer. Corre no fim de cada sincronização, cada pagamento com o cadeado da pessoa
 * (o mesmo de quem lhe paga), e o adiantado lê-se outra vez lá dentro. Devolve os segundos pagos.
 */
export async function applyPayoutCredit(connectionId: string, repository: PrismaTimeTrackingRepository) {
  let total = 0;
  for (const candidate of await repository.findPayoutsWithAllocations(connectionId)) {
    if (payoutCredit(candidate.grossAmount, candidate.allocations).amount <= 0) continue;
    total += await repository.locked(`payout:${candidate.personId}`, async (tx) => {
      const payout = await tx.findPayoutWithAllocations(candidate.id);
      if (!payout) return 0;
      const credit = payoutCredit(payout.grossAmount, payout.allocations);
      if (credit.amount <= 0) return 0;
      const open = (await tx.findPersonEntries(payout.personId))
        .filter((entry) => !credit.clientId || entry.clientId === credit.clientId)
        .map((entry) => ({ entry, value: entryPayValue(entry) }))
        .filter(({ value }) => value.unpaidSeconds > 0 && value.rate > 0);
      const { chosen } = allocatePayAmount(open, credit.amount);
      if (!chosen.length) return 0;
      const allocations = chosen.map(({ entry, value }) => ({ entryId: entry.id, seconds: value.unpaidSeconds }));
      await tx.addPayoutAllocations(payout.id, allocations);
      return allocations.reduce((sum, allocation) => sum + allocation.seconds, 0);
    });
  }
  return total;
}

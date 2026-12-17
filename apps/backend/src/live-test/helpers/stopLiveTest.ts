import { PrismaLiveTestRepository } from '../repositories/prisma/prisma-live-test-repository';
import { findLiveTest } from './findLiveTest';
import { isActive } from './liveTestStatus';

/**
 * Manda parar um teste: fica `stopping` e o simulador fecha-o (as posições
 * abertas saem como no fim de uma simulação) e passa-o a `stopped`. Um que já
 * acabou fica como está.
 */
export async function stopLiveTest(
  userId: string,
  id: string,
  repository: PrismaLiveTestRepository,
) {
  const test = await findLiveTest(userId, id, repository);
  // Só muda se ainda estiver à espera ou a correr na altura de gravar: se o
  // simulador o acabou entretanto, devolve-se como ficou
  if (
    isActive(test.status) &&
    test.status !== 'stopping' &&
    (await repository.requestStop(id))
  ) {
    await repository.notify('live_test', id);
  }
  return findLiveTest(userId, id, repository);
}

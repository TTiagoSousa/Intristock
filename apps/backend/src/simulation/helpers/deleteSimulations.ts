import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaSimulationRepository } from '../repositories/prisma/prisma-simulation-repository';

const RUNNING_MESSAGE =
  'Uma das simulações está a correr: espera que acabe para a apagar';
const LIVE_MESSAGE =
  'Uma das simulações tem um teste ao vivo a correr: para-o antes de a apagar';

/**
 * Apaga simulações do utilizador, com os trades, o pedido de velas e os testes
 * ao vivo já parados de cada uma (as velas ficam no ClickHouse para as
 * próximas). Uma a correr não se apaga: o simulador ia gravar o resultado numa
 * simulação que já não existe; uma com um teste ao vivo ativo também não (o
 * teste ia com ela).
 */
export async function deleteSimulations(
  userId: string,
  ids: string[],
  repository: PrismaSimulationRepository,
) {
  const unique = [...new Set(ids)];
  const runs = await repository.findRunsToDelete(unique, userId);
  if (runs.length !== unique.length)
    throw new NotFoundException('Simulação não encontrada');
  // A cancelar ainda corre até o simulador a parar; uma cancelada já se apaga
  if (runs.some((run) => ['running', 'cancelling'].includes(run.status))) {
    throw new BadRequestException(RUNNING_MESSAGE);
  }
  if ((await repository.countActiveLiveTests(unique)) > 0) {
    throw new BadRequestException(LIVE_MESSAGE);
  }

  // O repositório volta a ver as duas coisas ao apagar: entre a verificação e o
  // apagar uma pode ter começado a correr ou ganho um teste ao vivo
  const deleted = await repository.deleteRuns(
    unique,
    runs.map((run) => run.downloadId),
  );
  if (deleted === null) {
    throw new BadRequestException(
      (await repository.countActiveLiveTests(unique)) > 0
        ? LIVE_MESSAGE
        : RUNNING_MESSAGE,
    );
  }
  return { deleted };
}

import { HttpException, HttpStatus } from '@nestjs/common';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { MAX_QUEUED_PER_WORKFLOW } from '../workflow.types';

/** Correr à mão só com lugar na fila do workflow (no máximo `MAX_QUEUED_PER_WORKFLOW`). */
export async function assertQueueRoom(
  workflowId: string,
  repository: Pick<PrismaWorkflowRepository, 'countQueued'>,
): Promise<void> {
  const queued = await repository.countQueued(workflowId);
  if (queued >= MAX_QUEUED_PER_WORKFLOW)
    throw new HttpException(
      `Este workflow já tem ${queued} execuções em fila — espera que avancem`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
}

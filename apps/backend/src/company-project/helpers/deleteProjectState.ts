import { BadRequestException } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';
import { CLOSED_GROUPS } from './projectConstants';
import { findOwnState } from './findOwnState';
import { readProjectSettings } from './readProjectSettings';

/**
 * Tira uma coluna (admin). Com tarefas, só com `moveTo` (para onde elas vão); fica
 * sempre pelo menos uma. Se era a de entrada, passa a ser a primeira das outras.
 */
export async function deleteProjectState(
  userId: string,
  companyId: string,
  projectId: string,
  stateId: string,
  moveTo: string | undefined,
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  const { project } = await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'admin',
    companyRepository,
    projectRepository,
  );
  await findOwnState(projectId, stateId, projectRepository);
  if ((await projectRepository.countStates(projectId)) <= 1) {
    throw new BadRequestException('O projeto fica sempre com uma coluna');
  }

  let target: { id: string; closed: boolean } | null = null;
  if (await projectRepository.countTasksInState(stateId)) {
    if (!moveTo)
      throw new BadRequestException(
        'A coluna tem tarefas — escolhe para onde vão',
      );
    if (moveTo === stateId)
      throw new BadRequestException('Escolhe outra coluna para as tarefas');
    const state = await findOwnState(projectId, moveTo, projectRepository);
    target = { id: state.id, closed: CLOSED_GROUPS.includes(state.group) };
  }
  await projectRepository.deleteState(stateId, target);

  const settings = readProjectSettings(project.settings);
  if (settings.defaultStateId === stateId) {
    const row = await projectRepository.findProject(projectId, userId);
    settings.defaultStateId = row?.states[0]?.id ?? null;
    await projectRepository.updateProject(projectId, {
      settings: settings as unknown as Prisma.InputJsonValue,
    });
  }
  return { id: stateId };
}

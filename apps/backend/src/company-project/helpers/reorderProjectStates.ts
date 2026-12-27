import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { assertProjectAccess } from './assertProjectAccess';

/** A ordem das colunas (admin): a lista tem de ter todas as do projeto, cada uma uma vez. */
export async function reorderProjectStates(
  userId: string,
  companyId: string,
  projectId: string,
  ids: string[],
  companyRepository: PrismaCompanyRepository,
  projectRepository: PrismaCompanyProjectRepository,
) {
  await assertProjectAccess(
    userId,
    companyId,
    projectId,
    'admin',
    companyRepository,
    projectRepository,
  );
  const row = await projectRepository.findProject(projectId, userId);
  if (!row) throw new NotFoundException('Projeto não encontrado');
  const current = new Set(row.states.map((state) => state.id));
  if (
    ids.length !== current.size ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => current.has(id))
  ) {
    throw new BadRequestException(
      'A ordem tem de ter todas as colunas do projeto',
    );
  }
  await projectRepository.setStateOrder(ids);
  return { ids };
}

import { NotFoundException } from '@nestjs/common';
import { PrismaCompanyProjectRepository } from '../repositories/prisma/prisma-company-project-repository';
import { ProjectDetailRow } from '../repositories/company-project-repository';

/** O projeto com as colunas, os módulos, os ciclos e os membros, para validar uma tarefa. */
export async function loadProjectContext(
  projectId: string,
  userId: string | null,
  projectRepository: PrismaCompanyProjectRepository,
): Promise<ProjectDetailRow> {
  const project = await projectRepository.findProject(projectId, userId ?? '');
  if (!project) throw new NotFoundException('Projeto não encontrado');
  return project;
}

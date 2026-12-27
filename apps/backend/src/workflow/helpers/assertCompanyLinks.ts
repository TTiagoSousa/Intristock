import { BadRequestException } from '@nestjs/common';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';

/** O software e o projeto a que um workflow se liga (só para filtrar) têm de ser da empresa. */
export async function assertCompanyLinks(
  companyId: string,
  links: { softwareId?: string | null; projectId?: string | null },
  repository: PrismaWorkflowRepository,
): Promise<void> {
  if (links.softwareId) {
    const software = await repository.findSoftware(links.softwareId);
    if (!software || software.companyId !== companyId)
      throw new BadRequestException('Esse software não é desta empresa');
  }
  if (links.projectId) {
    const project = await repository.findProjectBasic(links.projectId);
    if (!project || project.companyId !== companyId)
      throw new BadRequestException('Esse projeto não é desta empresa');
  }
}

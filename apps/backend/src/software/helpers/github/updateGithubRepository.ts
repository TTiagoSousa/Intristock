import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { UpdateGithubRepositoryDto } from '../../dto/github.dto';
import { assertSoftwareAccess } from '../assertSoftwareAccess';

/** Liga um repositório a um software da empresa (ou a nenhum) e liga ou desliga o «ver». */
export async function updateGithubRepository(
  userId: string,
  companyId: string,
  repositoryId: string,
  dto: UpdateGithubRepositoryDto,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.edit',
  );
  const repo = await repository.findRepository(repositoryId);
  if (!repo || repo.companyId !== companyId)
    throw new NotFoundException('Repositório não encontrado');
  if (
    dto.softwareId &&
    !(await repository.findSoftware(companyId, dto.softwareId))
  )
    throw new BadRequestException('O software não é desta empresa');

  await repository.updateRepository(repositoryId, {
    softwareId: dto.softwareId,
    watched: dto.watched,
  });
  const updated = (await repository.findRepositories(repo.connectionId)).find(
    (row) => row.id === repositoryId,
  )!;
  return {
    id: updated.id,
    githubId: updated.githubId,
    fullName: updated.fullName,
    htmlUrl: updated.htmlUrl,
    private: updated.private,
    defaultBranch: updated.defaultBranch,
    description: updated.description,
    watched: updated.watched,
    issuesSyncedAt: updated.issuesSyncedAt,
    software: updated.software,
  };
}

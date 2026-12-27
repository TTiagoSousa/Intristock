import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import { assertSoftwareAccess } from '../assertSoftwareAccess';

/**
 * As ligações da empresa ao GitHub (sem o token): cada uma é a chave de um repositório; as de
 * antes, com vários, vêm com `needsChoice` (escolher o repositório desta chave).
 */
export async function findGithubConnections(
  userId: string,
  companyId: string,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.view',
  );
  const connections = await repository.findConnections(companyId);
  return Promise.all(
    connections.map(async (connection) => {
      const repositories = (
        await repository.findRepositories(connection.id)
      ).map((repo) => ({
        id: repo.id,
        githubId: repo.githubId,
        fullName: repo.fullName,
        htmlUrl: repo.htmlUrl,
        private: repo.private,
        defaultBranch: repo.defaultBranch,
        description: repo.description,
        watched: repo.watched,
        issuesSyncedAt: repo.issuesSyncedAt,
        software: repo.software,
      }));
      return {
        ...connection,
        needsChoice: repositories.length > 1,
        repositories,
      };
    }),
  );
}

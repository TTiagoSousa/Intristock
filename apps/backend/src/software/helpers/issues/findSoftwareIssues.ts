import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaSoftwareRepository } from '../../repositories/prisma/prisma-software-repository';
import { PrismaGithubConnectionRepository } from '../../repositories/prisma/prisma-github-connection-repository';
import {
  GithubIssueFilter,
  GithubIssueView,
} from '../../repositories/github-repository';
import { ISSUES_PAGE_SIZE, SoftwareIssuesQueryDto } from '../../dto/github.dto';
import { GITHUB_ISSUE_STATUSES } from '../../softwareOptions';
import { assertSoftwareAccess } from '../assertSoftwareAccess';
import { findSoftwareRecord } from '../findSoftwareRecord';

export interface SoftwareIssueColumn {
  status: string;
  total: number;
  issues: GithubIssueView[];
}

/**
 * As issues e os PRs de um software (dos repositórios ligados a ele, já guardados: abrir nunca
 * vai ao GitHub), com os filtros feitos na base e às páginas por coluna (o estado do
 * IntriStock): sem `status`, as primeiras `take` de cada coluna, os totais de cada uma, as
 * etiquetas e os autores para os filtros e os repositórios (com o que a chave pode e a última
 * leitura); com `status`, só essa coluna a partir de `skip` (o «Carregar mais»). As que o
 * GitHub já não tem (`deleted`) não aparecem.
 */
export async function findSoftwareIssues(
  userId: string,
  companyId: string,
  idOrSlug: string,
  query: SoftwareIssuesQueryDto,
  softwareRepository: PrismaSoftwareRepository,
  repository: PrismaGithubConnectionRepository,
  companyRepository: PrismaCompanyRepository,
) {
  await assertSoftwareAccess(
    userId,
    companyId,
    companyRepository,
    'software.view',
  );
  const software = await findSoftwareRecord(
    companyId,
    idOrSlug,
    softwareRepository,
  );
  const repositories = await softwareRepository.findRepositories(software.id);
  const filter: GithubIssueFilter = {
    repositoryIds: repositories.map((repo) => repo.id),
    kind: query.kind,
    state: query.state,
    label: query.label?.trim() || undefined,
    author: query.author?.trim() || undefined,
    search: query.search?.trim() || undefined,
  };
  const take = query.take ?? ISSUES_PAGE_SIZE;
  const statuses = query.status ? [query.status] : [...GITHUB_ISSUE_STATUSES];

  const [counts, pages, facets] = await Promise.all([
    repository.countIssuesByStatus(filter),
    Promise.all(
      statuses.map((status) =>
        repository.findIssues(
          { ...filter, status },
          { skip: query.status ? (query.skip ?? 0) : 0, take },
        ),
      ),
    ),
    query.status ? null : repository.findIssueFacets(filter.repositoryIds),
  ]);
  const totals = new Map(counts.map((row) => [row.status, row.count]));
  const columns: SoftwareIssueColumn[] = statuses.map((status, index) => ({
    status,
    total: totals.get(status) ?? 0,
    issues: pages[index],
  }));

  return {
    repositories,
    columns,
    total: counts.reduce((sum, row) => sum + row.count, 0),
    ...(facets ?? {}),
  };
}

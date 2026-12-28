import { Injectable } from '@nestjs/common';
import { Prisma } from 'src/generated/prisma/client/client';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaGithubConnectionRepository } from './repositories/prisma/prisma-github-connection-repository';
import {
  CheckGithubTokenDto,
  CreateGithubConnectionDto,
  SoftwareIssuesQueryDto,
  UpdateGithubConnectionDto,
  UpdateGithubRepositoryDto,
} from './dto/github.dto';
import { findGithubConnections } from './helpers/github/findGithubConnections';
import { checkGithubConnection } from './helpers/github/checkGithubConnection';
import { createGithubConnection } from './helpers/github/createGithubConnection';
import { updateGithubConnection } from './helpers/github/updateGithubConnection';
import { deleteGithubConnection } from './helpers/github/deleteGithubConnection';
import { refreshGithubConnection } from './helpers/github/refreshGithubConnection';
import { keepGithubRepository } from './helpers/github/keepGithubRepository';
import { findSoftwareIssues } from './helpers/issues/findSoftwareIssues';
import { syncSoftwareIssues } from './helpers/issues/syncSoftwareIssues';
import { updateGithubIssueStatus } from './helpers/issues/updateGithubIssueStatus';
import { PrismaSoftwareRepository } from './repositories/prisma/prisma-software-repository';
import { GithubIssueSyncService } from './github-issue-sync.service';
import { GithubIssueStatus } from './softwareOptions';
import { updateGithubRepository } from './helpers/github/updateGithubRepository';
import { listNewIssues } from './helpers/github/listNewIssues';
import { listNewPullRequests } from './helpers/github/listNewPullRequests';
import { githubOperation } from './helpers/github/githubOperation';
import { GithubIssue, GithubPullRequest } from './helpers/github/githubItems';
import { WatchedGithubRepository } from './repositories/github-repository';

/**
 * As ligações de uma empresa ao GitHub (uma chave por repositório: na página do software e nas
 * Apps ligadas), as issues de cada software (o estado no IntriStock, que fecha e reabre no GitHub
 * com uma chave que o pode) e, para os workflows, a leitura das issues e dos PRs novos.
 */
@Injectable()
export class GithubService {
  constructor(
    private readonly repository: PrismaGithubConnectionRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly softwareRepository: PrismaSoftwareRepository,
    private readonly issueSync: GithubIssueSyncService,
  ) {}

  connections(userId: string, companyId: string) {
    return findGithubConnections(
      userId,
      companyId,
      this.repository,
      this.companyRepository,
    );
  }

  check(userId: string, companyId: string, dto: CheckGithubTokenDto) {
    return checkGithubConnection(
      userId,
      companyId,
      dto,
      this.companyRepository,
    );
  }

  // Com o repositório ligado a um software, as issues dele começam já a ler-se (em fundo)
  async connect(
    userId: string,
    companyId: string,
    dto: CreateGithubConnectionDto,
  ) {
    const created = await createGithubConnection(
      userId,
      companyId,
      dto,
      this.repository,
      this.companyRepository,
    );
    if (dto.softwareId) this.issueSync.syncInBackground(created.repositoryId);
    return created.connection;
  }

  updateConnection(
    userId: string,
    companyId: string,
    connectionId: string,
    dto: UpdateGithubConnectionDto,
  ) {
    return updateGithubConnection(
      userId,
      companyId,
      connectionId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  deleteConnection(userId: string, companyId: string, connectionId: string) {
    return deleteGithubConnection(
      userId,
      companyId,
      connectionId,
      this.repository,
      this.companyRepository,
    );
  }

  refreshConnection(userId: string, companyId: string, connectionId: string) {
    return refreshGithubConnection(
      userId,
      companyId,
      connectionId,
      this.repository,
      this.companyRepository,
    );
  }

  keepRepository(
    userId: string,
    companyId: string,
    connectionId: string,
    repositoryId: string,
  ) {
    return keepGithubRepository(
      userId,
      companyId,
      connectionId,
      repositoryId,
      this.repository,
      this.companyRepository,
    );
  }

  softwareIssues(
    userId: string,
    companyId: string,
    software: string,
    query: SoftwareIssuesQueryDto,
  ) {
    return findSoftwareIssues(
      userId,
      companyId,
      software,
      query,
      this.softwareRepository,
      this.repository,
      this.companyRepository,
    );
  }

  syncSoftwareIssues(userId: string, companyId: string, software: string) {
    return syncSoftwareIssues(
      userId,
      companyId,
      software,
      (ids) => this.issueSync.syncNow(ids),
      this.softwareRepository,
      this.companyRepository,
    );
  }

  updateIssueStatus(
    userId: string,
    companyId: string,
    issueId: string,
    status: GithubIssueStatus,
  ) {
    return updateGithubIssueStatus(
      userId,
      companyId,
      issueId,
      status,
      this.repository,
      this.companyRepository,
    );
  }

  updateRepository(
    userId: string,
    companyId: string,
    repositoryId: string,
    dto: UpdateGithubRepositoryDto,
  ) {
    return updateGithubRepository(
      userId,
      companyId,
      repositoryId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  // --- para os workflows (sem verificação de acesso: quem chama é o servidor) ---

  /** Os repositórios marcados para ver, das ligações não pausadas (de uma empresa ou de todas). */
  listWatchedRepositories(
    companyId?: string,
  ): Promise<WatchedGithubRepository[]> {
    return this.repository.findWatchedRepositories(companyId);
  }

  /** As issues criadas depois de `since` (sem os PRs), da mais antiga à mais recente. */
  listNewIssues(repositoryId: string, since: Date): Promise<GithubIssue[]> {
    return listNewIssues(repositoryId, since, this.repository);
  }

  /** Os pull requests criados depois de `since`, do mais antigo ao mais recente. */
  listNewPullRequests(
    repositoryId: string,
    since: Date,
  ): Promise<GithubPullRequest[]> {
    return listNewPullRequests(repositoryId, since, this.repository);
  }

  /**
   * Guarda onde um workflow vai num repositório (`GithubRepository.cursors`, JSON livre): as
   * chaves juntam-se às que lá estão (a leitura das issues a meio, `issuesBackfill`, fica).
   */
  saveCursors(repositoryId: string, cursors: Prisma.InputJsonObject) {
    return this.repository.mergeCursors(repositoryId, cursors);
  }

  /**
   * Uma operação de um passo de um workflow (listar, ler, abrir, comentar, fechar e
   * reabrir issues, listar PRs e execuções do Actions) num repositório da empresa.
   */
  workflowOperation(
    companyId: string,
    repositoryId: string,
    operation: string,
    params: Record<string, unknown>,
  ) {
    return githubOperation(
      companyId,
      repositoryId,
      operation,
      params,
      this.repository,
    );
  }
}

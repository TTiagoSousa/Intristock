import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { GithubConnection, Prisma } from 'src/generated/prisma/client/client';
import {
  GithubConnectionRepository,
  GithubConnectionView,
  GithubIssueFilter,
  GithubIssueRow,
  GithubIssueSyncTarget,
  GithubIssueView,
  GithubRepositoryRow,
  IssuesBackfill,
  WatchedGithubRepository,
} from '../github-repository';
import { ISSUES_BACKFILL_KEY } from '../../helpers/issues/readIssuesBackfill';

// Uma empresa ativa (nem desativada nem apagada) com o módulo `software` ligado (na empresa
// e no catálogo): só aí se usa o token de uma ligação
const USABLE_COMPANY = {
  company: {
    status: 'active',
    modules: {
      some: { isActive: true, module: { name: 'software', isActive: true } },
    },
  },
} satisfies Prisma.GithubConnectionWhereInput;

// E em fundo, só as ligações não pausadas (o «Atualizar» também lê uma pausada)
const USABLE_CONNECTION = {
  ...USABLE_COMPANY,
  paused: false,
} satisfies Prisma.GithubConnectionWhereInput;

const ISSUE_VIEW = {
  include: { statusChangedBy: { select: { id: true, fullName: true } } },
} as const;

// O estado de uma issue que o GitHub já não tem: fica cá (o histórico), fora das listas
export const DELETED_ISSUE_STATE = 'deleted';

/** O `where` da lista das issues de um software (sem `status`, para as contas por coluna). */
function issueWhere(
  filter: GithubIssueFilter,
  withStatus = true,
): Prisma.GithubIssueWhereInput {
  const search = filter.search?.trim();
  const number = search ? /^#?(\d{1,9})$/.exec(search)?.[1] : undefined;
  return {
    repositoryId: { in: filter.repositoryIds },
    state: filter.state ? filter.state : { not: DELETED_ISSUE_STATE },
    ...(withStatus && filter.status ? { status: filter.status } : {}),
    ...(filter.kind ? { kind: filter.kind } : {}),
    ...(filter.label ? { labels: { has: filter.label } } : {}),
    ...(filter.author ? { author: filter.author } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' as const } },
            ...(number ? [{ number: Number(number) }] : []),
          ],
        }
      : {}),
  };
}

// O id do GitHub é um BigInt: no JSON vai como texto
const issueView = <T extends { githubId: bigint }>(row: T) => ({
  ...row,
  githubId: row.githubId.toString(),
});

// Uma ligação para o ecrã: tudo menos o token
const CONNECTION_VIEW = {
  id: true,
  companyId: true,
  name: true,
  accountLogin: true,
  pollMinutes: true,
  paused: true,
  syncedAt: true,
  lastError: true,
  canWriteIssues: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { repositories: true } },
} satisfies Prisma.GithubConnectionSelect;

@Injectable()
export class PrismaGithubConnectionRepository implements GithubConnectionRepository {
  constructor(private readonly prisma: PrismaService) {}

  findConnections(companyId: string): Promise<GithubConnectionView[]> {
    return this.prisma.githubConnection.findMany({
      where: { companyId },
      orderBy: { createdAt: 'asc' },
      select: CONNECTION_VIEW,
    });
  }

  findConnectionView(
    companyId: string,
    id: string,
  ): Promise<GithubConnectionView | null> {
    return this.prisma.githubConnection.findFirst({
      where: { id, companyId },
      select: CONNECTION_VIEW,
    });
  }

  findConnection(id: string): Promise<GithubConnection | null> {
    return this.prisma.githubConnection.findUnique({ where: { id } });
  }

  createConnection(
    data: {
      companyId: string;
      name: string;
      accountLogin: string;
      token: string;
      pollMinutes: number;
      canWriteIssues: boolean;
      createdById: string;
    },
    repository: GithubRepositoryRow & { softwareId: string | null },
  ) {
    return this.prisma.githubConnection.create({
      data: {
        ...data,
        repositories: {
          create: { ...repository, companyId: data.companyId, watched: true },
        },
      },
    });
  }

  async updateConnection(
    id: string,
    data: Partial<
      Pick<
        GithubConnection,
        | 'name'
        | 'pollMinutes'
        | 'paused'
        | 'token'
        | 'lastError'
        | 'syncedAt'
        | 'canWriteIssues'
        | 'accountLogin'
      >
    >,
  ) {
    await this.prisma.githubConnection.update({ where: { id }, data });
  }

  // Os repositórios saem com ela (Cascade)
  async deleteConnection(id: string) {
    await this.prisma.githubConnection.delete({ where: { id } });
  }

  findRepositories(connectionId: string) {
    return this.prisma.githubRepository.findMany({
      where: { connectionId },
      orderBy: { fullName: 'asc' },
      include: { software: { select: { id: true, name: true, slug: true } } },
    });
  }

  findRepository(id: string) {
    return this.prisma.githubRepository.findUnique({
      where: { id },
      include: { connection: true },
    });
  }

  findRepositoryByGithubId(companyId: string, githubId: number) {
    return this.prisma.githubRepository.findFirst({
      where: { companyId, githubId },
      select: { id: true },
    });
  }

  async splitConnection(connection: GithubConnection, keepId: string) {
    return this.prisma.$transaction(async (tx) => {
      const others = await tx.githubRepository.findMany({
        where: { connectionId: connection.id, id: { not: keepId } },
        select: { id: true, fullName: true, softwareId: true },
      });
      let moved = 0;
      for (const repo of others.filter((row) => row.softwareId)) {
        const created = await tx.githubConnection.create({
          data: {
            companyId: connection.companyId,
            name: repo.fullName,
            accountLogin: connection.accountLogin,
            token: connection.token,
            pollMinutes: connection.pollMinutes,
            paused: connection.paused,
            canWriteIssues: false,
            createdById: connection.createdById,
          },
          select: { id: true },
        });
        await tx.githubRepository.update({
          where: { id: repo.id },
          data: { connectionId: created.id },
        });
        moved++;
      }
      const gone = others.filter((row) => !row.softwareId).map((row) => row.id);
      if (gone.length)
        await tx.githubRepository.deleteMany({ where: { id: { in: gone } } });
      const kept = await tx.githubRepository.findUniqueOrThrow({
        where: { id: keepId },
        select: { fullName: true },
      });
      await tx.githubConnection.update({
        where: { id: connection.id },
        data: { name: kept.fullName },
      });
      return { moved, removed: gone.length };
    });
  }

  async updateRepository(
    id: string,
    data: {
      softwareId?: string | null;
      watched?: boolean;
      cursors?: Prisma.InputJsonObject;
      meta?: GithubRepositoryRow;
    },
  ) {
    await this.prisma.githubRepository.update({
      where: { id },
      data: {
        ...(data.meta ?? {}),
        ...(data.softwareId !== undefined
          ? { softwareId: data.softwareId }
          : {}),
        ...(data.watched !== undefined ? { watched: data.watched } : {}),
        ...(data.cursors !== undefined ? { cursors: data.cursors } : {}),
      },
    });
  }

  findSoftware(companyId: string, softwareId: string) {
    return this.prisma.companySoftware.findFirst({
      where: { id: softwareId, companyId },
      select: { id: true },
    });
  }

  async findWatchedRepositories(
    companyId?: string,
  ): Promise<WatchedGithubRepository[]> {
    const rows = await this.prisma.githubRepository.findMany({
      where: {
        watched: true,
        ...(companyId ? { companyId } : {}),
        connection: USABLE_CONNECTION,
      },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        companyId: true,
        connectionId: true,
        softwareId: true,
        fullName: true,
        htmlUrl: true,
        cursors: true,
        connection: { select: { pollMinutes: true } },
      },
    });
    return rows.map(({ connection, ...row }) => ({
      ...row,
      pollMinutes: connection.pollMinutes,
    }));
  }

  async findIssueSyncTargets(
    filter: { repositoryIds?: string[] } | null,
  ): Promise<GithubIssueSyncTarget[]> {
    return this.prisma.githubRepository.findMany({
      where: filter?.repositoryIds
        ? { id: { in: filter.repositoryIds }, connection: USABLE_COMPANY }
        : { softwareId: { not: null }, connection: USABLE_CONNECTION },
      orderBy: { issuesSyncedAt: { sort: 'asc', nulls: 'first' } },
      select: {
        id: true,
        companyId: true,
        fullName: true,
        issuesSyncedAt: true,
        cursors: true,
        connection: true,
      },
    });
  }

  findIssueStates(repositoryId: string, numbers: number[]) {
    return this.prisma.githubIssue.findMany({
      where: { repositoryId, number: { in: numbers } },
      select: {
        id: true,
        number: true,
        state: true,
        status: true,
        updatedAtGithub: true,
      },
    });
  }

  // Uma linha que já existe só muda se o GitHub a mudou depois do que está guardado: uma
  // leitura que começou antes de uma escrita de volta não a desfaz
  async saveIssues(
    repositoryId: string,
    companyId: string,
    rows: { row: GithubIssueRow; id?: string; status?: string }[],
    syncedAt: Date,
  ) {
    await this.prisma.$transaction(
      rows.map(({ row, id, status }) =>
        id
          ? this.prisma.githubIssue.updateMany({
              where: { id, updatedAtGithub: { lt: row.updatedAtGithub } },
              data: {
                ...row,
                ...(status ? { status, statusChangedAt: syncedAt } : {}),
                syncedAt,
              },
            })
          : this.prisma.githubIssue.create({
              data: {
                ...row,
                repositoryId,
                companyId,
                status: status ?? 'todo',
                syncedAt,
              },
            }),
      ),
    );
  }

  // `cursors.issuesBackfill` muda sozinho na base (as outras chaves, dos workflows, ficam)
  async finishIssueSync(
    repositoryId: string,
    data: { syncedAt: Date | null; backfill: IssuesBackfill | null },
  ) {
    const backfill = data.backfill ? JSON.stringify(data.backfill) : null;
    await this.prisma.$executeRaw`
      UPDATE "GithubRepository"
      SET "cursors" = CASE
            WHEN ${backfill}::jsonb IS NULL THEN "cursors" - ${ISSUES_BACKFILL_KEY}::text
            ELSE jsonb_set("cursors", ARRAY[${ISSUES_BACKFILL_KEY}::text], ${backfill}::jsonb)
          END,
          "issuesSyncedAt" = COALESCE(${data.syncedAt}::timestamp, "issuesSyncedAt"),
          "updatedAt" = NOW()
      WHERE "id" = ${repositoryId}`;
  }

  // Junta na base (`||`): quem lê `cursors`, mexe e grava não apaga o que outro gravou entretanto
  // (a leitura das issues a meio não é de quem grava aqui)
  async mergeCursors(id: string, cursors: Prisma.InputJsonObject) {
    const rest: Record<string, unknown> = { ...cursors };
    delete rest[ISSUES_BACKFILL_KEY];
    await this.prisma.$executeRaw`
      UPDATE "GithubRepository"
      SET "cursors" = "cursors" || ${JSON.stringify(rest)}::jsonb,
          "updatedAt" = NOW()
      WHERE "id" = ${id}`;
  }

  async findIssues(
    filter: GithubIssueFilter,
    page: { skip: number; take: number },
  ): Promise<GithubIssueView[]> {
    if (!filter.repositoryIds.length) return [];
    const rows = await this.prisma.githubIssue.findMany({
      where: issueWhere(filter),
      orderBy: [{ updatedAtGithub: 'desc' }, { id: 'asc' }],
      skip: page.skip,
      take: page.take,
      ...ISSUE_VIEW,
    });
    return rows.map(issueView);
  }

  async countIssuesByStatus(filter: GithubIssueFilter) {
    if (!filter.repositoryIds.length) return [];
    const rows = await this.prisma.githubIssue.groupBy({
      by: ['status'],
      where: issueWhere(filter, false),
      _count: { _all: true },
    });
    return rows.map((row) => ({ status: row.status, count: row._count._all }));
  }

  // As etiquetas e os autores para os filtros (de todas, não só das da página)
  async findIssueFacets(repositoryIds: string[]) {
    if (!repositoryIds.length) return { labels: [], authors: [] };
    const [labels, authors] = await Promise.all([
      this.prisma.$queryRaw<{ label: string }[]>`
        SELECT DISTINCT l AS "label"
        FROM "GithubIssue", unnest("labels") AS l
        WHERE "repositoryId" = ANY(${repositoryIds}::text[])
          AND "state" <> ${DELETED_ISSUE_STATE}
        ORDER BY 1
        LIMIT 500`,
      this.prisma.githubIssue.findMany({
        where: {
          repositoryId: { in: repositoryIds },
          state: { not: DELETED_ISSUE_STATE },
          author: { not: null },
        },
        distinct: ['author'],
        orderBy: { author: 'asc' },
        take: 500,
        select: { author: true },
      }),
    ]);
    return {
      labels: labels.map((row) => row.label),
      authors: authors.map((row) => row.author!),
    };
  }

  findIssue(id: string) {
    return this.prisma.githubIssue.findUnique({
      where: { id },
      include: { repository: { include: { connection: true } } },
    });
  }

  async updateIssue(
    id: string,
    data: {
      status?: string;
      statusChangedAt?: Date;
      statusChangedById?: string;
      state?: string;
      closedAt?: Date | null;
      updatedAtGithub?: Date;
    },
  ): Promise<GithubIssueView> {
    return issueView(
      await this.prisma.githubIssue.update({
        where: { id },
        data,
        ...ISSUE_VIEW,
      }),
    );
  }

  async markIssueDeleted(id: string) {
    await this.prisma.githubIssue.update({
      where: { id },
      data: { state: DELETED_ISSUE_STATE, syncedAt: new Date() },
    });
  }
}

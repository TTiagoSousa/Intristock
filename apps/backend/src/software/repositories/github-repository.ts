import {
  GithubConnection,
  GithubIssue as GithubIssueModel,
  GithubRepository,
  Prisma,
} from 'src/generated/prisma/client/client';

/** Uma ligação para o ecrã: nunca o token. */
export type GithubConnectionView = Omit<GithubConnection, 'token'> & {
  _count: { repositories: number };
};

/** Um repositório como vem do GitHub. */
export interface GithubRepositoryRow {
  githubId: number;
  fullName: string;
  htmlUrl: string;
  private: boolean;
  defaultBranch: string | null;
  description: string | null;
}

/** Uma issue ou PR como se grava (`GithubIssue`), sem o estado do IntriStock. */
export interface GithubIssueRow {
  githubId: bigint;
  number: number;
  kind: 'issue' | 'pull';
  title: string;
  body: string;
  state: string;
  draft: boolean;
  mergedAt: Date | null;
  labels: string[];
  author: string | null;
  assignees: string[];
  comments: number;
  url: string;
  openedAt: Date;
  updatedAtGithub: Date;
  closedAt: Date | null;
}

/** Um repositório cujas issues se leem: a ligação com o token (cifrado). */
export interface GithubIssueSyncTarget {
  id: string;
  companyId: string;
  fullName: string;
  issuesSyncedAt: Date | null;
  // Com `issuesBackfill`: uma leitura que parou no limite de páginas e continua na volta seguinte
  cursors: unknown;
  connection: GithubConnection;
}

/** Uma leitura das issues a meio (`cursors.issuesBackfill`): o `since` e a página onde ia. */
export interface IssuesBackfill {
  since: string | null;
  page: number;
  // Quando começou (a primeira volta)
  startedAt: string;
}

/** Os filtros da lista das issues de um software (feitos na base). */
export interface GithubIssueFilter {
  repositoryIds: string[];
  status?: string;
  kind?: string;
  state?: string;
  label?: string;
  author?: string;
  search?: string;
}

/** Uma issue no ecrã, com quem lhe mudou o estado. */
export type GithubIssueView = Omit<GithubIssueModel, 'githubId'> & {
  githubId: string;
  statusChangedBy: { id: string; fullName: string } | null;
};

export interface GithubConnectionRepository {
  findConnections(companyId: string): Promise<GithubConnectionView[]>;
  findConnectionView(
    companyId: string,
    id: string,
  ): Promise<GithubConnectionView | null>;
  // Com o token (cifrado): só para quem fala com o GitHub
  findConnection(id: string): Promise<GithubConnection | null>;
  // Uma ligação com o seu repositório, numa transação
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
  ): Promise<GithubConnection>;
  updateConnection(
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
  ): Promise<void>;
  deleteConnection(id: string): Promise<void>;
  findRepositories(connectionId: string): Promise<
    (GithubRepository & {
      software: { id: string; name: string; slug: string } | null;
    })[]
  >;
  findRepository(
    id: string,
  ): Promise<(GithubRepository & { connection: GithubConnection }) | null>;
  // O mesmo repositório do GitHub já ligado nesta empresa (noutra chave)
  findRepositoryByGithubId(
    companyId: string,
    githubId: number,
  ): Promise<{ id: string } | null>;
  updateRepository(
    id: string,
    data: {
      softwareId?: string | null;
      watched?: boolean;
      cursors?: Prisma.InputJsonObject;
      meta?: GithubRepositoryRow;
    },
  ): Promise<void>;
  // Uma ligação antiga com vários: o que fica, os ligados a um software passam cada um para
  // uma ligação nova com o mesmo token e os outros saem
  splitConnection(
    connection: GithubConnection,
    keepId: string,
  ): Promise<{ moved: number; removed: number }>;
  findSoftware(
    companyId: string,
    softwareId: string,
  ): Promise<{ id: string } | null>;
  // Os repositórios a ver (`watched`) das ligações não pausadas: o que os workflows percorrem
  findWatchedRepositories(
    companyId?: string,
  ): Promise<WatchedGithubRepository[]>;

  // As issues
  findIssueSyncTargets(
    filter: { repositoryIds?: string[] } | null,
  ): Promise<GithubIssueSyncTarget[]>;
  findIssueStates(
    repositoryId: string,
    numbers: number[],
  ): Promise<
    {
      id: string;
      number: number;
      state: string;
      status: string;
      updatedAtGithub: Date;
    }[]
  >;
  // Uma linha já guardada só muda se o `updatedAtGithub` dela for mais antigo
  saveIssues(
    repositoryId: string,
    companyId: string,
    rows: { row: GithubIssueRow; id?: string; status?: string }[],
    syncedAt: Date,
  ): Promise<void>;
  // O fim de uma volta: `syncedAt` (a leitura acabou) e onde ficou a que vai a meio (ou `null`)
  finishIssueSync(
    repositoryId: string,
    data: { syncedAt: Date | null; backfill: IssuesBackfill | null },
  ): Promise<void>;
  // Junta estas chaves às de `cursors` (as de outros, como a das issues, ficam)
  mergeCursors(id: string, cursors: Prisma.InputJsonObject): Promise<void>;
  findIssues(
    filter: GithubIssueFilter,
    page: { skip: number; take: number },
  ): Promise<GithubIssueView[]>;
  countIssuesByStatus(
    filter: GithubIssueFilter,
  ): Promise<{ status: string; count: number }[]>;
  findIssueFacets(
    repositoryIds: string[],
  ): Promise<{ labels: string[]; authors: string[] }>;
  findIssue(id: string): Promise<
    | (GithubIssueModel & {
        repository: GithubRepository & { connection: GithubConnection };
      })
    | null
  >;
  updateIssue(
    id: string,
    data: {
      status?: string;
      statusChangedAt?: Date;
      statusChangedById?: string;
      state?: string;
      closedAt?: Date | null;
      updatedAtGithub?: Date;
    },
  ): Promise<GithubIssueView>;
  // Uma issue que o GitHub já não tem (apagada ou fora do alcance do token): sai das listas
  markIssueDeleted(id: string): Promise<void>;
}

export interface WatchedGithubRepository {
  id: string;
  companyId: string;
  connectionId: string;
  softwareId: string | null;
  fullName: string;
  htmlUrl: string;
  cursors: unknown;
  pollMinutes: number;
}

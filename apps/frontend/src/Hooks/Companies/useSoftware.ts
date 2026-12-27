import { useCallback, useEffect, useState } from "react";
import http from "../../Service/httpService";
import { End_Points } from "../../Service/endPoints";
import { getErrorMessage } from "../useAsyncRequest";

// As listas fechadas do módulo `software` (as mesmas do backend, `softwareOptions.ts`)
export const SOFTWARE_KINDS = [
  "web",
  "mobile",
  "desktop",
  "api",
  "selfhost",
  "automation",
  "other",
] as const;
export type Software_Kind = (typeof SOFTWARE_KINDS)[number];
export const SOFTWARE_STATUSES = [
  "idea",
  "development",
  "beta",
  "live",
  "discontinued",
] as const;
export type Software_Status = (typeof SOFTWARE_STATUSES)[number];
export const SOFTWARE_PRICING_MODELS = [
  "free",
  "subscription",
  "one_time",
  "freemium",
  "selfhost_license",
  "internal",
] as const;
export type Software_Pricing_Model = (typeof SOFTWARE_PRICING_MODELS)[number];
export const SOFTWARE_PAYMENT_CATEGORIES = [
  "store_registration",
  "domain",
  "hosting",
  "services",
  "license",
  "marketing",
  "sale",
  "subscription",
  "other",
] as const;
export type Software_Payment_Category =
  (typeof SOFTWARE_PAYMENT_CATEGORIES)[number];

export const SOFTWARE_COMPONENT_KINDS = [
  "web",
  "android",
  "ios",
  "desktop",
  "backend",
  "api",
  "extension",
  "cli",
  "selfhost",
  "other",
] as const;
export type Software_Component_Kind = (typeof SOFTWARE_COMPONENT_KINDS)[number];

// Quantas cores há (os tokens `software-color-N` e `software-label-N`)
export const SOFTWARE_COLOR_COUNT = 8;

// Depois de gravar um software: o menu e as listas voltam a pedir
export const SOFTWARE_CHANGED_EVENT = "software:changed";
export const notifySoftwareChanged = () =>
  window.dispatchEvent(new Event(SOFTWARE_CHANGED_EVENT));

// De quantos em quantos minutos se leem as issues e os PRs
export const GITHUB_POLL_MINUTES = [5, 15, 60] as const;

// O estado de uma issue no IntriStock (as colunas do quadro, por esta ordem)
export const GITHUB_ISSUE_STATUSES = [
  "backlog",
  "todo",
  "in_progress",
  "review",
  "done",
  "cancelled",
] as const;
export type Github_Issue_Status = (typeof GITHUB_ISSUE_STATUSES)[number];

export interface Software_Label {
  id: string;
  name: string;
  color: number;
}

export interface Software_Person {
  id: string;
  fullName: string;
  email: string;
}

export interface Software_Component {
  id: string;
  softwareId: string;
  name: string;
  kind: Software_Component_Kind;
  status: Software_Status;
  url: string | null;
  storeUrl: string | null;
  version: string | null;
  notes: string;
  position: number;
}

export interface Software {
  id: string;
  companyId: string;
  name: string;
  slug: string;
  kind: Software_Kind;
  status: Software_Status;
  pricingModel: Software_Pricing_Model | null;
  tagline: string | null;
  description: string;
  color: number;
  ownerId: string | null;
  techStack: string[];
  license: string | null;
  audience: string | null;
  currentVersion: string | null;
  website: string | null;
  docsUrl: string | null;
  supportEmail: string | null;
  // YYYY-MM-DD (ISO à meia-noite UTC)
  startedAt: string | null;
  launchedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Na lista e na página: com o responsável e as etiquetas
export interface Software_View extends Software {
  owner: Software_Person | null;
  labels: Software_Label[];
}

export interface Software_List_Item extends Software_View {
  _count: { payments: number; repositories: number; components: number };
}

export interface Software_Payment {
  id: string;
  paymentType: "pay" | "receive" | "internal_transfer";
  partyType: string;
  status: "draft" | "completed" | "cancelled";
  amount: number;
  exchangeRate: number;
  companyAmount: number;
  paymentDate: string;
  description: string | null;
  reference: string | null;
  softwareCategory: Software_Payment_Category | null;
  currency: { id: string; shortCode: string; symbol: string };
  supplier: { id: string; name: string; slug: string } | null;
}

export interface Software_Money {
  costs: number;
  income: number;
  net: number;
}

export interface Software_Detail {
  software: Software_View & { components: Software_Component[] };
  currency: { id: string; shortCode: string; symbol: string } | null;
  totals: Software_Money & { count: number };
  byCategory: (Software_Money & {
    category: Software_Payment_Category | "none";
    count: number;
  })[];
  byMonth: (Software_Money & { month: string })[];
  repositories: Software_Repository[];
}

// Uma página dos pagamentos de um software (as contas vêm na página, somadas no servidor)
export interface Software_Payments_Page {
  items: Software_Payment[];
  total: number;
  page: number;
  pageSize: number;
}

// Um repositório ligado a um software, com o que a chave dele pode
export interface Software_Repository {
  id: string;
  fullName: string;
  htmlUrl: string;
  private: boolean;
  watched: boolean;
  description: string | null;
  issuesSyncedAt: string | null;
  connection: {
    id: string;
    name: string;
    accountLogin: string;
    canWriteIssues: boolean;
    paused: boolean;
    pollMinutes: number;
    lastError: string | null;
  };
}

export interface Github_Issue {
  id: string;
  repositoryId: string;
  githubId: string;
  number: number;
  kind: "issue" | "pull";
  title: string;
  body: string;
  state: "open" | "closed";
  draft: boolean;
  mergedAt: string | null;
  labels: string[];
  author: string | null;
  assignees: string[];
  comments: number;
  url: string;
  openedAt: string;
  updatedAtGithub: string;
  closedAt: string | null;
  status: Github_Issue_Status;
  statusChangedAt: string | null;
  statusChangedBy: { id: string; fullName: string } | null;
}

// Uma coluna do quadro: as primeiras issues dela e quantas são com os filtros
export interface Software_Issue_Column {
  status: Github_Issue_Status;
  total: number;
  issues: Github_Issue[];
}

export interface Software_Issues {
  repositories: Software_Repository[];
  columns: Software_Issue_Column[];
  total: number;
  // Para os filtros (de todas as issues, não só das carregadas)
  labels: string[];
  authors: string[];
}

// Os filtros do quadro (feitos no servidor)
export interface Software_Issue_Filters {
  kind?: "issue" | "pull";
  state?: "open" | "closed";
  label?: string;
  author?: string;
  search?: string;
}

// Quantas issues de cada coluna vêm de cada vez (o mesmo do backend)
export const ISSUES_PAGE_SIZE = 50;

export interface Software_Payload {
  name: string;
  kind: Software_Kind;
  status: Software_Status;
  pricingModel: Software_Pricing_Model | null;
  tagline: string | null;
  description: string;
  color: number;
  ownerId: string | null;
  techStack: string[];
  license: string | null;
  audience: string | null;
  currentVersion: string | null;
  website: string | null;
  docsUrl: string | null;
  supportEmail: string | null;
  startedAt: string | null;
  launchedAt: string | null;
  labelIds: string[];
}

export type Software_Component_Payload = Pick<
  Software_Component,
  "name" | "kind" | "status" | "url" | "storeUrl" | "version" | "notes"
>;

// Um software no painel (a classificação e os lançamentos)
interface Software_Brief {
  id: string;
  name: string;
  slug: string;
  kind: Software_Kind;
  status: Software_Status;
  color: number;
}

export interface Software_Overview {
  currency: { id: string; shortCode: string; symbol: string } | null;
  counts: { total: number; byStatus: Record<Software_Status, number> };
  totals: Software_Money & { count: number };
  byCategory: (Software_Money & {
    category: Software_Payment_Category | "none";
    count: number;
  })[];
  byMonth: (Software_Money & { month: string })[];
  ranking: (Software_Brief & Software_Money & { count: number })[];
  upcoming: (Software_Brief & { launchedAt: string; days: number })[];
  labels: (Software_Label & Software_Money & { count: number })[];
  unlabelled: Software_Money & { count: number };
  issues: (Software_Brief & {
    open: number;
    issues: number;
    pulls: number;
    byStatus: Partial<Record<Github_Issue_Status, number>>;
  })[];
}

export interface Github_Repository {
  id: string;
  githubId: number;
  fullName: string;
  htmlUrl: string;
  private: boolean;
  defaultBranch: string | null;
  description: string | null;
  watched: boolean;
  issuesSyncedAt: string | null;
  software: { id: string; name: string; slug: string } | null;
}

export interface Github_Connection {
  id: string;
  companyId: string;
  name: string;
  accountLogin: string;
  pollMinutes: number;
  paused: boolean;
  syncedAt: string | null;
  lastError: string | null;
  canWriteIssues: boolean;
  createdAt: string;
  _count: { repositories: number };
  // Uma chave de antes com vários repositórios: escolher o dela
  needsChoice: boolean;
  repositories: Github_Repository[];
}

export interface Github_Check {
  account: { login: string; name: string | null; avatarUrl: string | null };
  repositories: {
    githubId: number;
    fullName: string;
    private: boolean;
    description: string | null;
    // Só com um repositório (`null` quando o token vê vários)
    canWriteIssues: boolean | null;
  }[];
}

// Um GET que se refaz quando o endereço ou os parâmetros mudam (e com `reload`)
const useResource = <T>(
  url: string | null,
  params: Record<string, unknown> = {},
) => {
  const key = JSON.stringify(params);
  const id = url ? `${url}?${key}` : null;
  const [state, setState] = useState<{
    id: string;
    data: T | null;
    error: string | null;
  } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url || !id) return;
    let cancelled = false;
    http
      .get<T>(url, { params: JSON.parse(key) })
      .then((response) => {
        if (!cancelled) setState({ id, data: response.data, error: null });
      })
      .catch((reason) => {
        if (!cancelled)
          setState((previous) => ({
            id,
            data: previous?.id === id ? previous.data : null,
            error: getErrorMessage(reason),
          }));
      });
    return () => {
      cancelled = true;
    };
  }, [url, key, id, version]);

  // Um software gravado noutro sítio (o formulário, as etiquetas) faz voltar a pedir
  useEffect(() => {
    const bump = () => setVersion((value) => value + 1);
    window.addEventListener(SOFTWARE_CHANGED_EVENT, bump);
    return () => window.removeEventListener(SOFTWARE_CHANGED_EVENT, bump);
  }, []);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = state && state.id === id ? state : null;
  return { data: current?.data ?? null, error: current?.error ?? null, reload };
};

/** O software da empresa (também o formulário de um pagamento o lê). */
export const useSoftwareList = (companyId: string | undefined) =>
  useResource<Software_List_Item[]>(
    companyId ? End_Points.Company_Software_Endpoint(companyId) : null,
  );

/** A página de um software, pelo slug do endereço. */
export const useSoftwareDetail = (
  companyId: string | undefined,
  slug: string | undefined,
  months: number,
) =>
  useResource<Software_Detail>(
    companyId && slug
      ? End_Points.Company_Software_Item_Endpoint(companyId, slug)
      : null,
    {
      months,
    },
  );

/** O painel de todo o software da empresa (a Visão geral do módulo). */
export const useSoftwareOverview = (
  companyId: string | undefined,
  months: number,
) =>
  useResource<Software_Overview>(
    companyId
      ? End_Points.Company_Software_Meta_Endpoint(companyId, "overview")
      : null,
    {
      months,
    },
  );

/** As etiquetas da empresa, com quantos softwares têm cada uma. */
export const useSoftwareLabels = (companyId: string | undefined) =>
  useResource<(Software_Label & { _count: { software: number } })[]>(
    companyId
      ? End_Points.Company_Software_Meta_Endpoint(companyId, "labels")
      : null,
  );

/** Quem pode ser o responsável de um software: o dono e os membros com conta. */
export const useSoftwarePeople = (companyId: string | undefined) =>
  useResource<(Software_Person & { isOwner: boolean })[]>(
    companyId
      ? End_Points.Company_Software_Meta_Endpoint(companyId, "people")
      : null,
  );

/** Uma página dos pagamentos de um software (10, os mais recentes primeiro). */
export const useSoftwarePayments = (
  companyId: string | undefined,
  slug: string | undefined,
  page: number,
) =>
  useResource<Software_Payments_Page>(
    companyId && slug
      ? `${End_Points.Company_Software_Item_Endpoint(companyId, slug)}/payments`
      : null,
    { page },
  );

/** As issues e os PRs de um software (os guardados), as primeiras de cada coluna com os filtros. */
export const useSoftwareIssues = (
  companyId: string | undefined,
  slug: string | undefined,
  filters: Software_Issue_Filters,
) =>
  useResource<Software_Issues>(
    companyId && slug
      ? `${End_Points.Company_Software_Item_Endpoint(companyId, slug)}/issues`
      : null,
    filters as Record<string, unknown>,
  );

export const useGithubConnections = (companyId: string | undefined) =>
  useResource<Github_Connection[]>(
    companyId ? End_Points.Github_Endpoint(companyId, "connections") : null,
  );

// As escritas: devolvem a resposta ou atiram o erro (o ecrã mostra-o)
export const softwareApi = {
  create: (companyId: string, body: Software_Payload) =>
    http
      .post<Software>(End_Points.Company_Software_Endpoint(companyId), body)
      .then((response) => response.data),
  update: (companyId: string, id: string, body: Partial<Software_Payload>) =>
    http
      .patch<Software>(
        End_Points.Company_Software_Item_Endpoint(companyId, id),
        body,
      )
      .then((response) => response.data),
  delete: (companyId: string, id: string) =>
    http.delete(End_Points.Company_Software_Item_Endpoint(companyId, id)),

  createComponent: (
    companyId: string,
    softwareId: string,
    body: Software_Component_Payload,
  ) =>
    http
      .post<Software_Component>(
        `${End_Points.Company_Software_Item_Endpoint(companyId, softwareId)}/components`,
        body,
      )
      .then((response) => response.data),
  updateComponent: (
    companyId: string,
    softwareId: string,
    componentId: string,
    body: Partial<Software_Component_Payload>,
  ) =>
    http
      .patch<Software_Component>(
        `${End_Points.Company_Software_Item_Endpoint(companyId, softwareId)}/components/${componentId}`,
        body,
      )
      .then((response) => response.data),
  deleteComponent: (
    companyId: string,
    softwareId: string,
    componentId: string,
  ) =>
    http.delete(
      `${End_Points.Company_Software_Item_Endpoint(companyId, softwareId)}/components/${componentId}`,
    ),
  reorderComponents: (companyId: string, softwareId: string, ids: string[]) =>
    http
      .post<Software_Component[]>(
        `${End_Points.Company_Software_Item_Endpoint(companyId, softwareId)}/components/reorder`,
        { ids },
      )
      .then((response) => response.data),

  createLabel: (companyId: string, body: { name: string; color: number }) =>
    http
      .post<Software_Label>(
        End_Points.Company_Software_Meta_Endpoint(companyId, "labels"),
        body,
      )
      .then((response) => response.data),
  updateLabel: (
    companyId: string,
    id: string,
    body: { name?: string; color?: number },
  ) =>
    http
      .patch<Software_Label>(
        End_Points.Company_Software_Meta_Endpoint(companyId, `labels/${id}`),
        body,
      )
      .then((response) => response.data),
  deleteLabel: (companyId: string, id: string) =>
    http.delete(
      End_Points.Company_Software_Meta_Endpoint(companyId, `labels/${id}`),
    ),
};

export const githubApi = {
  check: (companyId: string, token: string) =>
    http
      .post<Github_Check>(
        End_Points.Github_Endpoint(companyId, "connections/check"),
        { token },
      )
      .then((response) => response.data),
  connect: (
    companyId: string,
    body: {
      token: string;
      githubId: number;
      softwareId: string | null;
      pollMinutes?: number;
    },
  ) =>
    http
      .post<Github_Connection>(
        End_Points.Github_Endpoint(companyId, "connections"),
        body,
      )
      .then((response) => response.data),
  updateConnection: (
    companyId: string,
    id: string,
    body: {
      name?: string;
      pollMinutes?: number;
      paused?: boolean;
      token?: string;
    },
  ) =>
    http
      .patch(End_Points.Github_Endpoint(companyId, `connections/${id}`), body)
      .then((response) => response.data),
  deleteConnection: (companyId: string, id: string) =>
    http.delete(End_Points.Github_Endpoint(companyId, `connections/${id}`)),
  refreshConnection: (companyId: string, id: string) =>
    http
      .post(End_Points.Github_Endpoint(companyId, `connections/${id}/refresh`))
      .then((response) => response.data),
  keepRepository: (companyId: string, id: string, repositoryId: string) =>
    http
      .post<{ moved: number; removed: number }>(
        End_Points.Github_Endpoint(companyId, `connections/${id}/keep`),
        {
          repositoryId,
        },
      )
      .then((response) => response.data),
  // As seguintes de uma coluna (o «Carregar mais»), com os mesmos filtros
  moreIssues: (
    companyId: string,
    software: string,
    status: Github_Issue_Status,
    skip: number,
    filters: Software_Issue_Filters,
  ) =>
    http
      .get<Software_Issues>(
        `${End_Points.Company_Software_Item_Endpoint(companyId, software)}/issues`,
        {
          params: { ...filters, status, skip, take: ISSUES_PAGE_SIZE },
        },
      )
      .then((response) => response.data.columns[0]),
  syncIssues: (companyId: string, software: string) =>
    http
      .post<{ id: string; count?: number; error?: string }[]>(
        `${End_Points.Company_Software_Item_Endpoint(companyId, software)}/issues/sync`,
      )
      .then((response) => response.data),
  updateIssue: (companyId: string, id: string, status: Github_Issue_Status) =>
    http
      .patch<{
        // Nulo quando a issue já não existe no GitHub (`missing`: sai do quadro)
        issue: Github_Issue | null;
        github: "updated" | "local" | "failed" | "none" | "missing";
        message: string | null;
      }>(End_Points.Github_Endpoint(companyId, `issues/${id}`), { status })
      .then((response) => response.data),
  updateRepository: (
    companyId: string,
    id: string,
    body: { softwareId?: string | null; watched?: boolean },
  ) =>
    http
      .patch<Github_Repository>(
        End_Points.Github_Endpoint(companyId, `repositories/${id}`),
        body,
      )
      .then((response) => response.data),
};

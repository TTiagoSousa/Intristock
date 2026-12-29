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
  _count: { payments: number; components: number };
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
}

// Uma página dos pagamentos de um software (as contas vêm na página, somadas no servidor)
export interface Software_Payments_Page {
  items: Software_Payment[];
  total: number;
  page: number;
  pageSize: number;
}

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

import { useCallback, useEffect, useState } from 'react';
import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { getErrorMessage } from '../useAsyncRequest';

export const GOOGLE_KINDS = ['gmail', 'drive', 'tasks'] as const;
export type Google_Kind = (typeof GOOGLE_KINDS)[number];

export const isGoogleKind = (value: string | undefined): value is Google_Kind =>
  GOOGLE_KINDS.includes(value as Google_Kind);

export interface Google_Connection {
  id: string;
  kind: Google_Kind;
  email: string;
  status: 'active' | 'error' | 'paused';
  lastError: string | null;
  rulesRunAt: string | null;
  rulesCount: number;
  scopes: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Gmail_Stats {
  inboxTotal: number;
  inboxUnread: number;
  inboxRead: number;
  mailboxTotal: number;
}

export interface Drive_Stats {
  limit: number | null;
  usage: number;
  usageInDrive: number;
}

export interface Tasks_Stats {
  lists: { id: string; title: string }[];
}

export interface Google_Connection_Detail extends Google_Connection {
  stats: (Gmail_Stats | Drive_Stats | Tasks_Stats) | null;
  statsError: string | null;
}

export const LABEL_MODES = ['all_levels', 'last_only'] as const;
export const ARCHIVE_MINUTES = [30, 60, 240, 360] as const;

export interface Email_Rule_Input {
  name: string;
  isActive: boolean;
  conditionLogic: 'all' | 'any';
  fromContains: string[];
  subjectContains: string[];
  keywords: string[];
  excludeKeywords: string[];
  matchType: 'contains' | 'exact' | 'regex';
  mailKind: 'any' | 'direct' | 'bulk';
  hasAttachment: boolean | null;
  markAsRead: boolean;
  markAsImportant: boolean;
  markAsStarred: boolean;
  stopProcessing: boolean;
  removeFromInbox: boolean;
  removeFromInboxAfterDays: number | null;
  removeFromInboxAfterMinutes: number | null;
  removeOnlyIfRead: boolean;
  markAsReadOnRemove: boolean;
  starredExpiresAfterDays: number | null;
  importantExpiresAfterDays: number | null;
  importantExpiresOnStar: boolean;
  labelPaths: { path: string; labelMode: (typeof LABEL_MODES)[number] }[];
}

export interface Email_Rule extends Email_Rule_Input {
  id: string;
  connectionId: string;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface Email_Rule_Preview {
  query: string;
  count: number;
  capped: boolean;
  samples: { id: string; from: string; subject: string; receivedAt: string | null; isBulk: boolean }[];
}

export interface Email_Rules_Run {
  scope: 'inbox' | 'all';
  rulesEvaluated: number;
  messagesMatched: number;
  messagesModified: number;
  truncated: boolean;
  perRule: { ruleId: string; ruleName: string; matched: number; modified: number; error?: string }[];
}

export const emptyEmailRule = (): Email_Rule_Input => ({
  name: '',
  isActive: true,
  conditionLogic: 'all',
  fromContains: [],
  subjectContains: [],
  keywords: [],
  excludeKeywords: [],
  matchType: 'contains',
  mailKind: 'any',
  hasAttachment: null,
  markAsRead: false,
  markAsImportant: false,
  markAsStarred: false,
  stopProcessing: false,
  removeFromInbox: false,
  removeFromInboxAfterDays: null,
  removeFromInboxAfterMinutes: null,
  removeOnlyIfRead: false,
  markAsReadOnRemove: false,
  starredExpiresAfterDays: null,
  importantExpiresAfterDays: null,
  importantExpiresOnStar: false,
  labelPaths: [],
});

const path = (companyId: string, rest: string) => End_Points.Google_Endpoint(companyId, rest);

/** Um pedido GET com recarregar; muda de URL e volta a pedir (o anterior fica até chegar o novo). */
const useResource = <T>(url: string | null, params: Record<string, unknown> = {}) => {
  const key = JSON.stringify(params);
  const id = url ? `${url}?${key}` : null;
  const [state, setState] = useState<{ id: string; data: T | null; error: string | null } | null>(null);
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

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const current = state && state.id === id ? state : null;
  return { data: current?.data ?? null, error: current?.error ?? null, reload };
};

/** As contas Google da empresa (todas, ou de uma app). */
export const useGoogleConnections = (companyId: string | undefined, kind?: Google_Kind) =>
  useResource<Google_Connection[]>(companyId ? path(companyId, 'connections') : null, kind ? { kind } : {});

/** Uma conta e os números dela vistos agora no Google. */
export const useGoogleConnection = (companyId: string | undefined, connectionId: string | undefined) =>
  useResource<Google_Connection_Detail>(
    companyId && connectionId ? path(companyId, `connections/${connectionId}`) : null,
  );

export const useEmailRules = (companyId: string | undefined, connectionId: string | undefined) =>
  useResource<Email_Rule[]>(companyId && connectionId ? path(companyId, `connections/${connectionId}/rules`) : null);

// As escritas: devolvem a resposta ou atiram o erro (o ecrã mostra-o)
export const googleApi = {
  connect: async (companyId: string, kind: Google_Kind) =>
    (await http.post<{ url: string }>(path(companyId, 'connections/connect'), { kind })).data,
  callback: async (body: { state: string; code?: string; error?: string }) =>
    (
      await http.post<{
        companySlug: string | null;
        kind: Google_Kind | null;
        connectionId: string | null;
        error: 'cancelled' | 'failed' | 'scopes' | 'no_refresh' | null;
      }>(End_Points.Google_Callback_Endpoint(), body)
    ).data,
  setPaused: (companyId: string, id: string, paused: boolean) =>
    http.patch(path(companyId, `connections/${id}`), { status: paused ? 'paused' : 'active' }),
  disconnect: (companyId: string, id: string) => http.delete(path(companyId, `connections/${id}`)),
  createRule: (companyId: string, connectionId: string, rule: Email_Rule_Input) =>
    http.post<Email_Rule>(path(companyId, `connections/${connectionId}/rules`), rule),
  updateRule: (companyId: string, connectionId: string, ruleId: string, rule: Partial<Email_Rule_Input>) =>
    http.patch<Email_Rule>(path(companyId, `connections/${connectionId}/rules/${ruleId}`), rule),
  deleteRule: (companyId: string, connectionId: string, ruleId: string) =>
    http.delete(path(companyId, `connections/${connectionId}/rules/${ruleId}`)),
  previewRule: async (companyId: string, connectionId: string, rule: Email_Rule_Input) =>
    (await http.post<Email_Rule_Preview>(path(companyId, `connections/${connectionId}/rules/preview`), rule)).data,
  runRules: async (companyId: string, connectionId: string, scope: 'inbox' | 'all') =>
    (await http.post<Email_Rules_Run>(path(companyId, `connections/${connectionId}/rules/run`), { scope })).data,
};

/** O cliente OAuth do Google (Definições → APIs, só o admin). */
export interface Google_Settings {
  clientId: string;
  hasSecret: boolean;
  redirectUri: string;
}

export const googleSettingsApi = {
  get: async () => (await http.get<Google_Settings>(End_Points.Setup_Google_Endpoint())).data,
  save: async (body: { clientId: string; clientSecret?: string }) =>
    (await http.put<Google_Settings>(End_Points.Setup_Google_Endpoint(), body)).data,
};

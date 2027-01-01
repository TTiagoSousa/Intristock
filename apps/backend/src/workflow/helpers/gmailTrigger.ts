import { NewRun } from '../repositories/workflow-repository';
import { WorkflowGraph } from '../workflow.types';
import { buildRun } from './buildRun';

/** O que o gatilho «Email novo no Gmail» guarda no `triggerState`. */
export interface GmailTriggerState {
  connectionId: string;
  query: string;
  inboxOnly: boolean;
  /** Só os emails depois disto (segundos epoch): a hora de ligar, depois a última hora. */
  since: number;
  /** Os emails já vistos (não disparam outra vez), os últimos 200. */
  seen: string[];
  /** A última volta (ISO): vê-se de minuto a minuto, não a cada volta do agendador. */
  checkedAt: string;
}

/** De quanto em quanto tempo se vê a conta. */
export const GMAIL_CHECK_EVERY_MS = 60_000;
/** A janela da pesquisa: a última hora (os vistos não contam outra vez). */
const WINDOW_SECONDS = 3600;
const SEEN_MAX = 200;

export interface GmailTriggerConfig {
  connectionId: string;
  query: string;
  inboxOnly: boolean;
}

/** A configuração do gatilho tal como conta para o estado (sem a conta, nada). */
export function gmailTriggerConfig(
  config: Record<string, unknown>,
): GmailTriggerConfig | null {
  if (typeof config.connectionId !== 'string' || !config.connectionId)
    return null;
  return {
    connectionId: config.connectionId,
    query: typeof config.query === 'string' ? config.query.trim() : '',
    inboxOnly: config.inboxOnly !== false && config.inboxOnly !== 'false',
  };
}

/** O estado de um gatilho a começar agora (os emails de antes não contam). */
export const freshGmailState = (
  config: GmailTriggerConfig,
  now: Date,
): GmailTriggerState => ({
  ...config,
  since: Math.floor(now.getTime() / 1000),
  seen: [],
  checkedAt: now.toISOString(),
});

/** O estado guardado, se for desta conta e desta pesquisa (senão recomeça agora). */
export function readGmailState(
  raw: unknown,
  config: GmailTriggerConfig,
): GmailTriggerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const state = raw as Partial<GmailTriggerState>;
  if (
    state.connectionId !== config.connectionId ||
    state.query !== config.query ||
    state.inboxOnly !== config.inboxOnly ||
    typeof state.since !== 'number' ||
    typeof state.checkedAt !== 'string'
  )
    return null;
  return {
    ...config,
    since: state.since,
    checkedAt: state.checkedAt,
    seen: Array.isArray(state.seen)
      ? state.seen.filter((id): id is string => typeof id === 'string')
      : [],
  };
}

/** A pesquisa do Gmail desta volta: a do passo, a caixa de entrada e a janela. */
export function gmailTriggerQuery(state: GmailTriggerState): string {
  return [
    state.query,
    state.inboxOnly ? 'in:inbox' : '',
    '-in:sent',
    `after:${state.since}`,
  ]
    .filter(Boolean)
    .join(' ');
}

export interface TriggerEmail {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  isBulk: boolean;
  unread: boolean;
  labelIds: string[];
  receivedAt: Date | null;
}

/**
 * As execuções para os emails novos (dos mais antigos para os mais recentes): uma por
 * email ainda não visto, com o email em `email`/`item` e o `externalId` `gmail:<id>`; e o
 * estado seguinte (a janela anda para a última hora, os vistos ficam os últimos 200).
 */
export function planGmailRuns(
  workflow: { id: string; companyId: string },
  graph: WorkflowGraph,
  state: GmailTriggerState,
  emails: TriggerEmail[],
  account: { id: string; email: string },
  now = new Date(),
): { runs: NewRun[]; state: GmailTriggerState } {
  const seen = new Set(state.seen);
  const fresh = emails
    .filter((email) => !seen.has(email.id))
    .sort(
      (a, b) => (a.receivedAt?.getTime() ?? 0) - (b.receivedAt?.getTime() ?? 0),
    );
  const runs = fresh.map((email) => {
    const view = {
      ...email,
      receivedAt: email.receivedAt?.toISOString() ?? null,
    };
    return buildRun(
      workflow,
      graph,
      'gmail',
      {
        trigger: 'gmail',
        email: view,
        item: view,
        account,
        externalId: `gmail:${email.id}`,
      },
      null,
      now,
    );
  });
  const nowSeconds = Math.floor(now.getTime() / 1000);
  return {
    runs,
    state: {
      ...state,
      since: Math.max(state.since, nowSeconds - WINDOW_SECONDS),
      seen: [...state.seen, ...fresh.map((email) => email.id)].slice(-SEEN_MAX),
      checkedAt: now.toISOString(),
    },
  };
}

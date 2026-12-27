/** O que um gatilho do GitHub guarda no `triggerState`. */
export interface GithubTriggerState {
  /** O repositório que se via (outro repositório recomeça). */
  repositoryId: string;
  /** Daqui para a frente (ISO): a hora de ligar ou a da última issue vista. */
  since: string;
  /** Os ids do GitHub já vistos (os mais recentes), para nada disparar duas vezes. */
  seen: number[];
}

/** Quantos ids se guardam (as voltas pedem desde um pouco antes do `since`). */
export const SEEN_MAX = 200;
/** Cada volta pede desde um pouco antes, para não perder as que têm a mesma hora. */
export const OVERLAP_MS = 5 * 60 * 1000;

export interface TriggerItem {
  id: number;
  createdAt: Date | string;
}

const timeOf = (value: Date | string) => new Date(value).getTime();

/** O estado de um gatilho a começar agora (não vai buscar as issues antigas). */
export const freshTriggerState = (
  repositoryId: string,
  now: Date,
): GithubTriggerState => ({
  repositoryId,
  since: now.toISOString(),
  seen: [],
});

/** O estado guardado, se for deste repositório (senão o gatilho recomeça). */
export function readTriggerState(
  raw: unknown,
  repositoryId: string,
): GithubTriggerState | null {
  if (!raw || typeof raw !== 'object') return null;
  const state = raw as Partial<GithubTriggerState>;
  if (state.repositoryId !== repositoryId || typeof state.since !== 'string')
    return null;
  if (Number.isNaN(Date.parse(state.since))) return null;
  return {
    repositoryId,
    since: state.since,
    seen: Array.isArray(state.seen)
      ? state.seen.filter((id): id is number => typeof id === 'number')
      : [],
  };
}

/** Desde quando se pede ao GitHub: o `since` menos a folga. */
export const askSince = (state: GithubTriggerState) =>
  new Date(timeOf(state.since) - OVERLAP_MS);

/**
 * Os que ainda não se viram (depois de `since` menos a folga e fora dos `seen`), do mais
 * antigo ao mais recente, e o estado novo: o `since` passa à hora do mais recente e os
 * ids entram nos `seen` (só os `SEEN_MAX` mais recentes).
 */
export function dedupeTriggerItems<T extends TriggerItem>(
  state: GithubTriggerState,
  items: T[],
): { fresh: T[]; state: GithubTriggerState } {
  const seen = new Set(state.seen);
  const floor = askSince(state).getTime();
  const fresh = items
    .filter((item) => !seen.has(item.id) && timeOf(item.createdAt) > floor)
    .sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt));
  if (!fresh.length) return { fresh, state };
  const latest = Math.max(
    timeOf(state.since),
    ...fresh.map((item) => timeOf(item.createdAt)),
  );
  return {
    fresh,
    state: {
      repositoryId: state.repositoryId,
      since: new Date(latest).toISOString(),
      seen: [...state.seen, ...fresh.map((item) => item.id)].slice(-SEEN_MAX),
    },
  };
}

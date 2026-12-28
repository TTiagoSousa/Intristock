import { MAX_RETRIES } from '../workflow.types';

/** A espera mais comprida entre duas tentativas (um dia). */
const MAX_RETRY_MINUTES = 1440;

/**
 * Quando volta a tentar um passo que falhou na tentativa `attempt` (1 a primeira), pelas
 * definições do passo: `retries` novas tentativas (0 a 5) e `retryMinutes` de espera
 * antes da primeira, que dobra a cada uma (1, 2, 4… até um dia). Sem mais: null.
 */
export function retryPlan(
  config: Record<string, unknown>,
  attempt: number,
  now = new Date(),
): Date | null {
  const retries = Math.min(
    MAX_RETRIES,
    Math.max(0, Math.floor(Number(config.retries) || 0)),
  );
  if (attempt > retries) return null;
  const base = Math.max(1, Math.floor(Number(config.retryMinutes) || 1));
  const minutes = Math.min(MAX_RETRY_MINUTES, base * 2 ** (attempt - 1));
  return new Date(now.getTime() + minutes * 60_000);
}

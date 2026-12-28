const UNIT_MS: Record<string, number> = {
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
};

/** O intervalo mais curto (para nenhum workflow encher a fila). */
export const MIN_INTERVAL_MS = 5 * 60_000;
/** E o mais comprido (um ano). */
export const MAX_INTERVAL_MS = 366 * 86_400_000;

/**
 * O intervalo de um gatilho «A cada» em milissegundos (`amount` de `unit`: minutes, hours,
 * days), ou null se estiver fora dos limites (5 minutos a um ano) ou estragado.
 */
export function intervalMs(config: Record<string, unknown>): number | null {
  const amount = Number(config.amount);
  const unit =
    typeof config.unit === 'string' ? UNIT_MS[config.unit] : undefined;
  if (!unit || !Number.isInteger(amount) || amount < 1) return null;
  const ms = amount * unit;
  return ms >= MIN_INTERVAL_MS && ms <= MAX_INTERVAL_MS ? ms : null;
}

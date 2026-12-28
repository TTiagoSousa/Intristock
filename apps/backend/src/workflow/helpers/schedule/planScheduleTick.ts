/** Uma volta atrasada mais do que isto (o servidor esteve desligado) já não corre. */
export const MAX_LATE_MS = 30 * 60_000;

export interface ScheduleTick {
  /** Se corre agora. */
  fire: boolean;
  /** A volta seguinte a gravar (null: não há mais). */
  next: Date | null;
  /** Saltou-se uma volta atrasada (o servidor esteve desligado). */
  missed: boolean;
}

/**
 * O que fazer com um gatilho de horário numa volta do agendador. Sem `nextRunAt`
 * (acabado de ligar ou guardar) calcula-se a próxima e não corre. Na hora corre uma vez e
 * a seguinte conta-se a partir de agora; atrasado mais de 30 minutos (um arranque depois
 * de muito tempo desligado) não corre — nada de uma rajada no arranque —, salta para a
 * próxima. `nextAfter` dá a volta seguinte a um instante.
 */
export function planScheduleTick(
  nextRunAt: Date | null,
  now: Date,
  nextAfter: (after: Date) => Date | null,
): ScheduleTick {
  if (!nextRunAt) return { fire: false, next: nextAfter(now), missed: false };
  if (nextRunAt.getTime() > now.getTime())
    return { fire: false, next: nextRunAt, missed: false };
  const late = now.getTime() - nextRunAt.getTime() > MAX_LATE_MS;
  return { fire: !late, next: nextAfter(now), missed: late };
}

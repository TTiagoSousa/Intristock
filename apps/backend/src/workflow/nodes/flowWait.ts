import { parseLooseDate } from '../helpers/template/parseLooseDate';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

const UNIT_MS: Record<string, number> = {
  seconds: 1000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
};
/** A espera mais comprida (90 dias). */
const MAX_WAIT_MS = 90 * 86_400_000;

/** Quanto tempo de um campo `duration` (`{ amount, unit }`), em ms (null: estragado). */
export function durationMs(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null;
  const { amount, unit } = raw as Record<string, unknown>;
  const value = Number(amount);
  const ms = typeof unit === 'string' ? UNIT_MS[unit] : undefined;
  if (!ms || !Number.isFinite(value) || value <= 0) return null;
  return Math.min(MAX_WAIT_MS, value * ms);
}

/**
 * Espera um tempo (`duration`) ou até uma hora (`until`, com fichas: ISO, `AAAA-MM-DD
 * HH:mm` ou `DD/MM/AAAA HH:mm` à hora de Lisboa), até 90 dias, e segue por `out`. A
 * execução fica `waiting` na base: um reinício não a perde nem a encurta. Uma hora que já
 * passou segue logo.
 */
export const flowWait: NodeDefinition = {
  type: 'flow.wait',
  category: 'flow',
  app: 'core',
  ports: ['out'],
  config: [
    {
      key: 'mode',
      kind: 'select',
      options: ['duration', 'until'],
      default: 'duration',
      required: true,
    },
    {
      key: 'duration',
      kind: 'duration',
      default: { amount: 5, unit: 'minutes' },
      showIf: { key: 'mode', equals: ['duration'] },
    },
    {
      key: 'until',
      kind: 'text',
      template: true,
      maxLength: 200,
      showIf: { key: 'mode', equals: ['until'] },
    },
  ],
  validate: (config) =>
    config.mode === 'until'
      ? typeof config.until === 'string' && config.until.trim()
        ? []
        : ['until']
      : durationMs(config.duration)
        ? []
        : ['duration'],
  run: (ctx) => {
    const now = Date.now();
    let until: Date | null;
    if (ctx.config.mode === 'until') {
      until = parseLooseDate(configText(ctx, 'until', 200));
      if (!until) throw new Error('A hora até quando esperar não é uma data');
    } else {
      const ms = durationMs(ctx.config.duration);
      if (!ms) throw new Error('Falta dizer quanto tempo esperar');
      until = new Date(now + ms);
    }
    if (until.getTime() > now + MAX_WAIT_MS)
      throw new Error('Um passo espera no máximo 90 dias');
    const output = { until: until.toISOString() };
    return Promise.resolve(
      until.getTime() <= now ? { output } : { output, waitUntil: until },
    );
  },
};

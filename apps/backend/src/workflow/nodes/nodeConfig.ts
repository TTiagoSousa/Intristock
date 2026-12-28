import { renderValue } from '../helpers/template/renderValue';
import { ConfigField, NodeContext } from './nodeTypes';

/** Um campo de texto da configuração com as fichas trocadas e aparado (vazio: ''). */
export const configText = (ctx: NodeContext, key: string, max = 4000) =>
  ctx.render(ctx.config[key]).trim().slice(0, max);

/** Um número da configuração (com fichas), entre `min` e `max`; sem ele, o `fallback`. */
export function configNumber(
  ctx: NodeContext,
  key: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = renderValue(ctx.config[key], ctx.data);
  const value =
    typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (
    raw === undefined ||
    raw === null ||
    raw === '' ||
    !Number.isFinite(value)
  )
    return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

/** Um sim/não da configuração (`true`, ou o texto `true`). */
export const configFlag = (ctx: NodeContext, key: string, fallback = false) => {
  const value = ctx.config[key];
  if (value === undefined || value === null) return fallback;
  return value === true || value === 'true';
};

/** Uma lista da configuração; um campo que é uma ficha só (`{{n2.items}}`) dá o valor dela. */
export function configList(ctx: NodeContext, key: string): unknown[] {
  const raw = renderValue(ctx.config[key], ctx.data);
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim().startsWith('['))
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // um texto que não é JSON fica uma lista de um
    }
  return raw === undefined || raw === null || raw === '' ? [] : [raw];
}

/**
 * Os campos de um campo `fields` (`[{ key, value }]`) com as fichas trocadas (um valor que
 * é só uma ficha fica como está: uma lista, um número). Sem nome, saem.
 */
export function configFields(
  ctx: NodeContext,
  key: string,
): Record<string, unknown> {
  const raw = ctx.config[key];
  const out: Record<string, unknown> = {};
  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const name = (entry as Record<string, unknown>).key;
    if (typeof name !== 'string' || !name.trim()) continue;
    out[name.trim().slice(0, 80)] = renderValue(
      (entry as Record<string, unknown>).value,
      ctx.data,
    );
  }
  return out;
}

/** Os campos que todos os passos menos os gatilhos têm (as tentativas e o tempo). */
export const COMMON_FIELDS: ConfigField[] = [
  { key: 'retries', kind: 'number', min: 0, max: 5, default: 0 },
  { key: 'retryMinutes', kind: 'number', min: 1, max: 1440, default: 1 },
  { key: 'timeoutSeconds', kind: 'number', min: 1, max: 300 },
  // `continue`: uma falha segue pela primeira porta com o erro na saída
  {
    key: 'onFail',
    kind: 'select',
    options: ['default', 'continue'],
    default: 'default',
  },
];

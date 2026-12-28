import { ERROR_PORT } from '../workflow.types';

/** O nome de uma porta escrita à mão (um caso, uma categoria). */
const PORT_NAME = /^[\p{L}\p{N} _.-]{1,40}$/u;
/** As que um caso ou uma categoria não podem ter (as fixas dos nós e a de erro). */
const RESERVED = new Set([ERROR_PORT, 'out', 'other']);

/** O nome de uma porta de uma lista: um texto ou `{ port }`, aparado. */
const portName = (entry: unknown) =>
  (typeof entry === 'string'
    ? entry
    : entry && typeof entry === 'object'
      ? (entry as Record<string, unknown>).port
      : null
  )
    ?.toString()
    .trim() ?? '';

/**
 * As portas que a configuração dá a um nó (o `portsFrom`: os casos de um `switch`, as
 * categorias de uma classificação), pela ordem, sem repetidas nem as reservadas.
 */
export function dynamicPorts(
  config: Record<string, unknown>,
  key: string | undefined,
): string[] {
  if (!key || !Array.isArray(config[key])) return [];
  const ports: string[] = [];
  for (const entry of config[key] as unknown[]) {
    const name = portName(entry);
    if (PORT_NAME.test(name) && !RESERVED.has(name) && !ports.includes(name))
      ports.push(name);
  }
  return ports;
}

/** As entradas da lista que não dão uma porta válida (nome estragado, repetido ou reservado). */
export function badPortEntries(
  config: Record<string, unknown>,
  key: string,
): number {
  const list = Array.isArray(config[key]) ? (config[key] as unknown[]) : [];
  return list.length - dynamicPorts(config, key).length;
}

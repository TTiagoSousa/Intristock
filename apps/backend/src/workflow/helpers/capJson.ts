import { Prisma } from 'src/generated/prisma/client/client';

/** O tamanho máximo do que se guarda de um passo (a entrada e a saída), em JSON. */
const JSON_MAX = 60_000;

/** Um valor para guardar num passo: grande demais, fica só o princípio (`truncated`). */
export function capJson(value: unknown): Prisma.InputJsonValue {
  const text = JSON.stringify(value ?? null) ?? 'null';
  if (text.length <= JSON_MAX) return JSON.parse(text) as Prisma.InputJsonValue;
  return { truncated: true, preview: text.slice(0, JSON_MAX) };
}

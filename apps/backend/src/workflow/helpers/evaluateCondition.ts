/** O que um «Condição» compara com a issue ou o PR do gatilho. */
export const CONDITION_CHECKS = [
  'label_contains',
  'title_contains',
  'title_matches',
  'author_is',
  'body_contains',
  'is_draft',
] as const;
export type ConditionCheck = (typeof CONDITION_CHECKS)[number];

/** O texto mais comprido que se passa por uma expressão regular (contra as que demoram). */
const MATCH_INPUT_MAX = 1000;
export const PATTERN_MAX = 200;

const lower = (value: unknown) =>
  typeof value === 'string' ? value.toLowerCase() : '';

/** Se a expressão regular é válida (o «Título corresponde a»). */
export function isValidPattern(pattern: unknown): boolean {
  if (typeof pattern !== 'string' || pattern.length > PATTERN_MAX) return false;
  try {
    new RegExp(pattern, 'i');
    return true;
  } catch {
    return false;
  }
}

/**
 * Se a issue ou o PR (`item`) passa: a etiqueta tem o texto, o título contém ou
 * corresponde (expressão regular, sem contar maiúsculas), o autor é, o texto contém,
 * ou o PR é um rascunho. Sem item (correu à mão) nada passa menos o que compara vazio.
 */
export function evaluateCondition(
  check: string,
  value: unknown,
  item: Record<string, unknown> | null | undefined,
): boolean {
  const wanted = lower(value).trim();
  const subject = item ?? {};
  switch (check) {
    case 'label_contains': {
      const labels = Array.isArray(subject.labels) ? subject.labels : [];
      return labels.some((label) => lower(label).includes(wanted));
    }
    case 'title_contains':
      return lower(subject.title).includes(wanted);
    case 'title_matches': {
      if (!isValidPattern(value)) return false;
      const title =
        typeof subject.title === 'string'
          ? subject.title.slice(0, MATCH_INPUT_MAX)
          : '';
      return new RegExp(value as string, 'i').test(title);
    }
    case 'author_is':
      return lower(subject.author) === wanted.replace(/^@/, '');
    case 'body_contains':
      return lower(subject.body).includes(wanted);
    case 'is_draft':
      return subject.draft === true;
    default:
      return false;
  }
}

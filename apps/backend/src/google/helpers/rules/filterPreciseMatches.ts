import { mapWithLimit } from 'src/common/concurrency/mapWithLimit';
import { getMessageOverview } from '../../clients/gmailClient';
import { isSafePattern, MAX_INPUT_LENGTH } from './assertSafePatterns';

/** Ler cabeçalhos é um pedido por email, e a quota do Gmail conta-se por segundo. */
const HEADER_CONCURRENCY = 5;

export interface PreciseRule {
  matchType: string;
  mailKind: string;
  conditionLogic: string;
  fromContains: string[];
  subjectContains: string[];
}

function safeRegexTest(pattern: string, input: string): boolean {
  if (!isSafePattern(pattern)) return false;
  try {
    return new RegExp(pattern).test(input.slice(0, MAX_INPUT_LENGTH));
  } catch {
    return false;
  }
}

/**
 * O From vem como `"Nome" <endereco@x.pt>`: o exato aceita o endereço, o nome ou o
 * cabeçalho completo, sem distinguir maiúsculas.
 */
export function fromMatchesExactly(value: string, from: string): boolean {
  const expected = value.trim().toLowerCase();
  const address = /<([^>]+)>/.exec(from)?.[1] ?? from;
  const name = from.replace(/<[^>]*>/, '').replace(/"/g, '');
  return [from, address, name].some(
    (candidate) => candidate.trim().toLowerCase() === expected,
  );
}

/** Se os cabeçalhos de um email passam o filtro fino da regra (tipo de envio, exato, regex). */
export function matchesPrecisely(
  rule: PreciseRule,
  headers: { from: string; subject: string; isBulk: boolean },
): boolean {
  if (rule.mailKind === 'bulk' && !headers.isBulk) return false;
  if (rule.mailKind === 'direct' && headers.isBulk) return false;
  if (rule.matchType === 'contains') return true;
  const exact = rule.matchType === 'exact';
  const checks: boolean[] = [];
  if (rule.fromContains.length > 0)
    checks.push(
      rule.fromContains.some((value) =>
        exact
          ? fromMatchesExactly(value, headers.from)
          : safeRegexTest(value, headers.from),
      ),
    );
  if (rule.subjectContains.length > 0)
    checks.push(
      rule.subjectContains.some((value) =>
        exact
          ? headers.subject.trim().toLowerCase() === value.trim().toLowerCase()
          : safeRegexTest(value, headers.subject),
      ),
    );
  if (checks.length === 0) return true;
  return rule.conditionLogic === 'any'
    ? checks.some(Boolean)
    : checks.every(Boolean);
}

/** Se a regra só se decide lendo os cabeçalhos de cada email (não só com a pesquisa). */
export const needsHeaders = (rule: PreciseRule) =>
  rule.matchType !== 'contains' || rule.mailKind !== 'any';

/** Os emails (de entre estes) que passam o filtro fino; sem ele, a pesquisa já chegou. */
export async function filterPreciseMatches(
  rule: PreciseRule,
  accessToken: string,
  candidateIds: string[],
): Promise<string[]> {
  if (!needsHeaders(rule)) return candidateIds;
  const verdicts = await mapWithLimit(
    candidateIds,
    HEADER_CONCURRENCY,
    async (id) =>
      matchesPrecisely(rule, await getMessageOverview(accessToken, id)),
  );
  return candidateIds.filter((_, index) => verdicts[index]);
}

import { BadRequestException } from '@nestjs/common';

// Contra regex que encravam o processo (ReDoS): padrões curtos, sem quantificadores dentro
// de grupos que também se repetem — (a+)+, (a|aa)* — e o texto testado cortado.
const MAX_PATTERN_LENGTH = 200;
export const MAX_INPUT_LENGTH = 1000;
const NESTED_QUANTIFIER = /\((?:[^()\\]|\\.)*[+*}](?:[^()\\]|\\.)*\)\s*[+*{]/;
const REPEATED_ALTERNATION = /\((?:[^()\\]|\\.)*\|(?:[^()\\]|\\.)*\)\s*[+*{]/;

export function isSafePattern(pattern: string): boolean {
  return (
    pattern.length <= MAX_PATTERN_LENGTH &&
    !NESTED_QUANTIFIER.test(pattern) &&
    !REPEATED_ALTERNATION.test(pattern)
  );
}

/** Numa regra `regex`, cada padrão tem de compilar e não pode ser dos que encravam. */
export function assertSafePatterns(rule: {
  matchType?: string | null;
  fromContains?: string[] | null;
  subjectContains?: string[] | null;
}): void {
  if (rule.matchType !== 'regex') return;
  for (const pattern of [
    ...(rule.fromContains ?? []),
    ...(rule.subjectContains ?? []),
  ]) {
    try {
      new RegExp(pattern);
    } catch {
      throw new BadRequestException(`Regex inválida: ${pattern}`);
    }
    if (!isSafePattern(pattern))
      throw new BadRequestException(
        `Regex recusada (${pattern}): no máximo 200 caracteres e sem repetições dentro de grupos que também se repetem, como (a+)+ ou (a|b)*`,
      );
  }
}

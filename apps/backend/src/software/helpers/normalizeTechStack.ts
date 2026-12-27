/**
 * As tecnologias de um software como se gravam: sem espaços à volta, sem vazias e sem repetidas
 * (sem contar maiúsculas: fica a primeira que se escreveu), pela ordem em que vieram.
 */
export function normalizeTechStack(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const value = raw.trim().replace(/\s+/g, ' ');
    const key = value.toLowerCase();
    if (!value || seen.has(key)) continue;
    seen.add(key);
    result.push(value);
  }
  return result;
}

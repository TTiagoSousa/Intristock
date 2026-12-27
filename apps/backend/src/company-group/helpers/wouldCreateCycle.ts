/**
 * Pôr `companyId` debaixo de `parentId` fecha um ciclo? Fecha se, a subir da mãe nova pelas
 * mães dela (`parentOf`), se chega à própria empresa — ou se a mãe é a própria empresa.
 * Um ciclo que já lá estivesse (dados estragados) não prende o ciclo: para ao repetir.
 */
export function wouldCreateCycle(
  companyId: string,
  parentId: string | null,
  parentOf: (id: string) => string | null | undefined,
): boolean {
  const seen = new Set<string>();
  let cursor: string | null | undefined = parentId;
  while (cursor) {
    if (cursor === companyId) return true;
    if (seen.has(cursor)) return false;
    seen.add(cursor);
    cursor = parentOf(cursor);
  }
  return false;
}

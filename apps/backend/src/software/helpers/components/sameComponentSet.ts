/** Se a ordem nova tem todas as partes do software, cada uma uma vez, e nenhuma de fora. */
export function sameComponentSet(existing: string[], ordered: string[]) {
  if (existing.length !== ordered.length) return false;
  const known = new Set(existing);
  return (
    new Set(ordered).size === ordered.length &&
    ordered.every((id) => known.has(id))
  );
}

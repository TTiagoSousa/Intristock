/** Uma lista de etiquetas: só textos, sem espaços à volta, sem vazias nem repetidas. */
export function cleanLabels(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const label = item.trim().slice(0, 40);
    if (!label || seen.has(label.toLowerCase())) continue;
    seen.add(label.toLowerCase());
    labels.push(label);
  }
  return labels;
}

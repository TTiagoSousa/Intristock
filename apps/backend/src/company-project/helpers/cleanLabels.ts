import { LABEL_MAX, LABELS_MAX } from './projectConstants';

/** As etiquetas de uma tarefa: sem espaços a mais, sem vazias nem repetidas (sem contar maiúsculas). */
export function cleanLabels(labels: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of labels) {
    const label = raw.trim().replace(/\s+/g, ' ').slice(0, LABEL_MAX);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= LABELS_MAX) break;
  }
  return out;
}

import { RatedEntry } from '../repositories/time-tracking-repository';
import { entryPayValue } from './entryPayValue';

type Open = { entry: RatedEntry; value: ReturnType<typeof entryPayValue> };

const HALF_CENT = 0.005;

/**
 * Paga um valor a quem fez as horas, das horas por pagar mais antigas para a frente, até ele
 * acabar: a última pode ficar paga em parte (os segundos que o valor paga ao preço dela). As de
 * preço 0 entram enquanto houver valor (não gastam nada). Devolve as escolhidas (com os segundos que se pagam) e o
 * que sobrou — o que se pagou a mais, que fica adiantado à pessoa.
 */
export function allocatePayAmount(open: Open[], amount: number): { chosen: Open[]; left: number } {
  let left = amount;
  const chosen: Open[] = [];
  for (const row of open) {
    if (row.value.unpaidSeconds <= 0) continue;
    if (left <= 0) break;
    if (row.value.rate <= 0) {
      chosen.push(row);
      continue;
    }
    // Meio cêntimo de folga: o valor por pagar é exato (45,8611 €) e quem paga escreve 45,86 €
    if (left + HALF_CENT >= row.value.unpaidAmount) {
      chosen.push(row);
      left -= row.value.unpaidAmount;
      continue;
    }
    const part = Math.floor((left / row.value.rate) * 3600);
    if (part > 0) chosen.push({ ...row, value: { ...row.value, unpaidSeconds: part } });
    left = 0;
  }
  return { chosen, left: Math.max(Math.round(left * 100) / 100, 0) };
}

import { CLOSED_GROUPS } from './projectConstants';

/**
 * A data em que a tarefa fechou, ao mudar de coluna: entra numa fechada (feita ou
 * cancelada) → agora; de uma fechada para outra fica a que tinha; abre → nula.
 */
export function completedAtFor(
  fromGroup: string,
  toGroup: string,
  current: Date | null,
  now: Date = new Date(),
): Date | null {
  if (!CLOSED_GROUPS.includes(toGroup)) return null;
  if (CLOSED_GROUPS.includes(fromGroup) && current) return current;
  return now;
}

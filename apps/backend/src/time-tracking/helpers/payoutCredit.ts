import { RatedEntry } from '../repositories/time-tracking-repository';
import { entryPayValue } from './entryPayValue';

const round = (value: number) => Math.round(value * 100) / 100;
// Abaixo de um cêntimo não há adiantado (os arredondamentos dos segundos pagos em parte)
const CENT = 0.01;

/**
 * O que um pagamento a quem fez as horas pagou a mais (fica adiantado à pessoa): o bruto menos o
 * valor das horas que já paga (os segundos de cada uma ao preço dela). E o cliente em que se
 * gasta: se pagou só horas de um cliente (um pack passado à pessoa), as seguintes desse cliente;
 * senão, quaisquer horas dela (`null`).
 */
export function payoutCredit(
  grossAmount: number,
  allocations: { seconds: number; entry: RatedEntry }[],
): { amount: number; clientId: string | null } {
  const used = allocations.reduce(
    (sum, allocation) => sum + (allocation.seconds / 3600) * entryPayValue(allocation.entry).rate,
    0,
  );
  const amount = round(grossAmount - used);
  const clients = new Set(allocations.map((allocation) => allocation.entry.clientId));
  const clientId = clients.size === 1 ? ([...clients][0] ?? null) : null;
  return { amount: amount >= CENT ? amount : 0, clientId };
}

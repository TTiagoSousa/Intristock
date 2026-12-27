// O mínimo de um movimento que as contas do stock precisam (a linha do Prisma serve)
export interface StockRow {
  id: string;
  type: string;
  // Decimal do Prisma ou número: converte-se com `Number`
  quantity: unknown;
  unitCost: unknown;
  occurredAt: Date;
  createdAt: Date;
}

/**
 * A ordem em que o stock aconteceu: o dia do movimento e, no mesmo dia, a ordem
 * em que se gravaram (o id só desempata, para a ordem ser sempre a mesma).
 */
export function compareStockMovements(
  a: Pick<StockRow, 'id' | 'occurredAt' | 'createdAt'>,
  b: Pick<StockRow, 'id' | 'occurredAt' | 'createdAt'>,
) {
  return (
    a.occurredAt.getTime() - b.occurredAt.getTime() ||
    a.createdAt.getTime() - b.createdAt.getTime() ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

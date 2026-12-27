import { CompanyStockMovement } from 'src/generated/prisma/client/client';

/** Os campos de um movimento de stock que entram no registo de alterações (a data só com o dia). */
export function stockMovementAuditFields(movement: CompanyStockMovement): Record<string, unknown> {
  return {
    itemId: movement.itemId,
    type: movement.type,
    quantity: movement.quantity,
    unitCost: movement.unitCost,
    occurredAt: movement.occurredAt.toISOString().slice(0, 10),
    note: movement.note,
  };
}

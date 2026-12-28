import { companyActionsOf } from './companyActions';
import { configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * O saldo do stock (o de hoje, ou num dia `AAAA-MM-DD`): com `itemId`, só esse item
 * (`quantity`, `value`); sem ele, todos (até 200). Com as permissões de quem guardou o
 * passo (`stock.view`).
 */
export const companyStockBalance: NodeDefinition = {
  type: 'company.stock_balance',
  category: 'company',
  app: 'company',
  ports: ['out'],
  permissions: ['stock.view'],
  config: [
    { key: 'itemId', kind: 'text', template: true, maxLength: 64 },
    { key: 'asOf', kind: 'text', template: true, maxLength: 40 },
  ],
  run: async (ctx) => {
    const asOf = configText(ctx, 'asOf', 40);
    if (asOf && !DAY.test(asOf))
      throw new Error('O dia do saldo tem de ser AAAA-MM-DD');
    const rows = await companyActionsOf(ctx).stockBalance(
      ctx.actorId,
      ctx.companyId,
      asOf || undefined,
    );
    const itemId = configText(ctx, 'itemId', 64);
    if (!itemId) return { output: { items: rows, count: rows.length } };
    const item = rows.find(
      (row) =>
        row &&
        typeof row === 'object' &&
        ((row as Record<string, unknown>).itemId === itemId ||
          (row as Record<string, unknown>).id === itemId),
    ) as Record<string, unknown> | undefined;
    return {
      output: {
        item: item ?? null,
        found: Boolean(item),
        quantity: item?.quantity ?? 0,
        value: item?.totalValue ?? item?.value ?? 0,
      },
    };
  },
};

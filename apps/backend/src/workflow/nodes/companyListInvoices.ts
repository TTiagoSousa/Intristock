import { companyActionsOf } from './companyActions';
import { configFlag, configNumber } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * As faturas da empresa por liquidar (`openOnly`) ou só as em atraso (`overdue`), a pagar
 * ou a receber, até 50, com as permissões de quem guardou o passo (`invoices.view`).
 */
export const companyListInvoices: NodeDefinition = {
  type: 'company.list_invoices',
  category: 'company',
  app: 'company',
  ports: ['out'],
  permissions: ['invoices.view'],
  config: [
    {
      key: 'direction',
      kind: 'select',
      options: ['', 'payable', 'receivable'],
      default: '',
    },
    { key: 'openOnly', kind: 'boolean', default: true },
    { key: 'overdue', kind: 'boolean', default: false },
    { key: 'take', kind: 'number', min: 1, max: 50, default: 20 },
  ],
  run: async (ctx) => {
    const query: Record<string, unknown> = {
      take: configNumber(ctx, 'take', 20, 1, 50),
      openOnly: configFlag(ctx, 'openOnly', true),
      overdue: configFlag(ctx, 'overdue'),
    };
    if (
      ctx.config.direction === 'payable' ||
      ctx.config.direction === 'receivable'
    )
      query.direction = ctx.config.direction;
    const { rows, total } = await companyActionsOf(ctx).listInvoices(
      ctx.actorId,
      ctx.companyId,
      query,
    );
    return { output: { invoices: rows, count: rows.length, total } };
  },
};

import { companyActionsOf } from './companyActions';
import { configNumber, configText } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Os pagamentos da empresa com os filtros da lista (tipo, estado, datas `AAAA-MM-DD`,
 * fornecedor, pesquisa), os mais recentes primeiro, até 50; com as permissões de quem
 * guardou o passo (`payments.view`).
 */
export const companyListPayments: NodeDefinition = {
  type: 'company.list_payments',
  category: 'company',
  app: 'company',
  ports: ['out'],
  permissions: ['payments.view'],
  config: [
    {
      key: 'paymentType',
      kind: 'select',
      options: ['', 'pay', 'receive', 'internal_transfer'],
      default: '',
    },
    {
      key: 'status',
      kind: 'select',
      options: ['', 'draft', 'completed', 'cancelled'],
      default: '',
    },
    { key: 'from', kind: 'text', template: true, maxLength: 40 },
    { key: 'to', kind: 'text', template: true, maxLength: 40 },
    { key: 'supplierId', kind: 'text', template: true, maxLength: 64 },
    { key: 'q', kind: 'text', template: true, maxLength: 100 },
    { key: 'take', kind: 'number', min: 1, max: 50, default: 20 },
  ],
  run: async (ctx) => {
    const query: Record<string, unknown> = {
      take: configNumber(ctx, 'take', 20, 1, 50),
    };
    for (const key of [
      'paymentType',
      'status',
      'from',
      'to',
      'supplierId',
      'q',
    ]) {
      const value = configText(ctx, key, 100);
      if (value) query[key] = value;
    }
    const { rows, total } = await companyActionsOf(ctx).listPayments(
      ctx.actorId,
      ctx.companyId,
      query,
    );
    return { output: { payments: rows, count: rows.length, total } };
  },
};

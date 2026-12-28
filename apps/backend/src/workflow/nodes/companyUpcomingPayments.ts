import { companyActionsOf } from './companyActions';
import { configNumber } from './nodeConfig';
import { NodeDefinition } from './nodeTypes';

/**
 * Os próximos pagamentos (os salários e os recibos verdes por pagar, dos 2 meses para trás
 * aos `months` à frente), com as permissões de quem guardou o passo.
 */
export const companyUpcomingPayments: NodeDefinition = {
  type: 'company.upcoming_payments',
  category: 'company',
  app: 'company',
  ports: ['out'],
  permissions: ['salaries.view', 'payments.view'],
  config: [{ key: 'months', kind: 'number', min: 1, max: 12, default: 1 }],
  run: async (ctx) => {
    const upcoming = await companyActionsOf(ctx).upcomingPayments(
      ctx.actorId,
      ctx.companyId,
      configNumber(ctx, 'months', 1, 1, 12),
    );
    return { output: { upcoming } };
  },
};

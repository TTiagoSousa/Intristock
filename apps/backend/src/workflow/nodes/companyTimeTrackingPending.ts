import { companyActionsOf } from './companyActions';
import { NodeDefinition } from './nodeTypes';

/**
 * O que está pendente no banco de horas: o que os clientes ainda não pagaram e o que
 * falta pagar a cada pessoa, com as permissões de quem guardou o passo (`timesheet.view`).
 */
export const companyTimeTrackingPending: NodeDefinition = {
  type: 'company.time_tracking_pending',
  category: 'company',
  app: 'company',
  ports: ['out'],
  permissions: ['timesheet.view'],
  config: [],
  run: async (ctx) => {
    const pending = await companyActionsOf(ctx).timeTrackingPending(
      ctx.actorId,
      ctx.companyId,
    );
    return { output: { pending } };
  },
};

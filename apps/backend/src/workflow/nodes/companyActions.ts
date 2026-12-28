import { CompanyActions, NodeContext } from './nodeTypes';

/** As ações da empresa, ou um erro claro se este processo não as tem. */
export function companyActionsOf(ctx: NodeContext): CompanyActions {
  if (!ctx.deps.company)
    throw new Error('As ações da empresa não estão disponíveis');
  return ctx.deps.company;
}

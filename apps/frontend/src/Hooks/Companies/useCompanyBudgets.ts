import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useCompanyResource } from './useCompanyResource';

export const BUDGET_SCOPES = ['all', 'supplier', 'supplier_group', 'software'] as const;
export type Budget_Scope = (typeof BUDGET_SCOPES)[number];

export interface Company_Budget {
  id: string;
  name: string;
  paymentType: 'pay' | 'receive';
  periodStart: string;
  periodEnd: string;
  scope: Budget_Scope;
  supplierId: string | null;
  supplierGroupId: string | null;
  softwareId: string | null;
  // Na moeda da empresa
  amount: number;
  target: { id: string; name: string; slug?: string } | null;
  paymentCount: number;
  actual: number;
  usedPct: number;
  remaining: number;
  // ok, a partir de 80% `warning`, passou dos 100% `over`
  state: 'ok' | 'warning' | 'over';
}

export interface Budget_Payload {
  name: string;
  paymentType: 'pay' | 'receive';
  periodStart: string;
  periodEnd: string;
  scope: Budget_Scope;
  supplierId?: string | null;
  supplierGroupId?: string | null;
  softwareId?: string | null;
  amount: number;
}

export const useCompanyBudgets = (companyId: string | undefined) =>
  useCompanyResource<Company_Budget[]>(companyId ? End_Points.Company_Budgets_Endpoint(companyId) : null);

export const budgetApi = {
  create: (companyId: string, payload: Budget_Payload) =>
    http.post(End_Points.Company_Budgets_Endpoint(companyId), payload),
  update: (companyId: string, id: string, payload: Budget_Payload) =>
    http.patch(End_Points.Company_Budgets_Endpoint(companyId, id), payload),
  remove: (companyId: string, id: string) => http.delete(End_Points.Company_Budgets_Endpoint(companyId, id)),
};

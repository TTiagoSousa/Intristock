import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useCompanyResource } from './useCompanyResource';

export const RECURRING_STATUSES = ['active', 'paused', 'ended'] as const;
export type Recurring_Status = (typeof RECURRING_STATUSES)[number];

type Money_Currency = { id: string; shortCode: string; symbol: string; rate: number };

export interface Recurring_Payment {
  id: string;
  name: string;
  paymentType: 'pay' | 'receive';
  supplierId: string | null;
  supplier: { id: string; name: string; slug: string; groupId: string | null } | null;
  amount: number;
  currencyId: string;
  currency: Money_Currency;
  fromBankAccountId: string | null;
  toBankAccountId: string | null;
  intervalMonths: number;
  dayOfMonth: number;
  startDate: string;
  endDate: string | null;
  softwareId: string | null;
  software: { id: string; name: string; slug: string } | null;
  softwareCategory: string | null;
  status: Recurring_Status;
  notes: string | null;
  // O próximo período por pagar (YYYY-MM) e o dia dele; o último pago
  nextPeriod: string | null;
  nextDate: string | null;
  lastPaidPeriod: string | null;
  paidCount: number;
}

export interface Recurring_Due {
  recurringId: string;
  name: string;
  paymentType: 'pay' | 'receive';
  supplier: { id: string; name: string; slug: string } | null;
  period: string;
  date: string;
  overdue: boolean;
  // Já há um rascunho (ou um cancelado) para este período: não se regista outra vez
  draftPaymentId: string | null;
  amount: number;
  currency: Money_Currency;
  fromBankAccountId: string | null;
  toBankAccountId: string | null;
  softwareId: string | null;
  softwareCategory: string | null;
}

export interface Recurring_Payload {
  name: string;
  paymentType: 'pay' | 'receive';
  supplierId?: string | null;
  amount: number;
  currencyId?: string;
  fromBankAccountId?: string | null;
  toBankAccountId?: string | null;
  intervalMonths?: number;
  dayOfMonth?: number;
  startDate: string;
  endDate?: string | null;
  softwareId?: string | null;
  softwareCategory?: string | null;
  status?: Recurring_Status;
  notes?: string | null;
}

export const useRecurringPayments = (companyId: string | undefined) =>
  useCompanyResource<Recurring_Payment[]>(companyId ? End_Points.Company_Recurring_Payments_Endpoint(companyId) : null);

/** Os períodos por registar, dos em atraso aos dos próximos `months` meses. */
export const useRecurringDue = (companyId: string | undefined, months: number) =>
  useCompanyResource<Recurring_Due[]>(
    companyId ? End_Points.Company_Recurring_Payments_Endpoint(companyId, 'upcoming') : null,
    { months },
  );

export const recurringApi = {
  create: (companyId: string, payload: Recurring_Payload) =>
    http.post(End_Points.Company_Recurring_Payments_Endpoint(companyId), payload),
  update: (companyId: string, id: string, payload: Partial<Recurring_Payload>) =>
    http.patch(End_Points.Company_Recurring_Payments_Endpoint(companyId, id), payload),
  remove: (companyId: string, id: string) => http.delete(End_Points.Company_Recurring_Payments_Endpoint(companyId, id)),
};

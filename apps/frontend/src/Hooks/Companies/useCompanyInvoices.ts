import http from '../../Service/httpService';
import { End_Points } from '../../Service/endPoints';
import { useCompanyResource } from './useCompanyResource';

export const INVOICE_DIRECTIONS = ['payable', 'receivable'] as const;
export type Invoice_Direction = (typeof INVOICE_DIRECTIONS)[number];

// O que se grava; o atraso calcula-se do vencimento (`overdue`)
export const INVOICE_STATUSES = ['draft', 'open', 'partial', 'paid', 'cancelled'] as const;
export type Invoice_Status = (typeof INVOICE_STATUSES)[number];

export const INVOICES_PAGE_SIZE = 10;

type Money_Currency = { id: string; shortCode: string; symbol: string };

export interface Company_Invoice {
  id: string;
  direction: Invoice_Direction;
  supplierId: string | null;
  supplier: { id: string; name: string; slug: string } | null;
  number: string;
  issueDate: string;
  dueDate: string | null;
  currencyId: string;
  currency: Money_Currency;
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  // O que falta pagar (0 num rascunho, numa paga ou numa cancelada)
  outstanding: number;
  status: Invoice_Status;
  overdue: boolean;
  daysOverdue: number;
  notes: string | null;
  softwareId: string | null;
  createdAt: string;
}

export interface Company_Invoice_Line {
  id: string;
  itemId: string | null;
  item: { id: string; name: string } | null;
  description: string;
  quantity: number;
  unitPrice: number;
  netAmount: number;
  taxId: string | null;
  tax: { id: string; name: string; rate: number } | null;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  position: number;
}

export interface Company_Invoice_Allocation {
  // O id da alocação (para a tirar)
  id: string;
  // Na moeda da fatura
  amount: number;
  createdAt: string;
  payment: {
    id: string;
    paymentDate: string;
    paymentType: string;
    amount: number;
    exchangeRate: number;
    reference: string | null;
    description: string | null;
    status: string;
    currency: Money_Currency;
  };
}

export interface Company_Invoice_Detail extends Company_Invoice {
  lines: Company_Invoice_Line[];
  payments: Company_Invoice_Allocation[];
  software: { id: string; name: string; slug: string } | null;
  createdBy: { id: string; fullName: string } | null;
}

export interface Invoice_Ageing_Buckets {
  notDue: number;
  days0to30: number;
  days31to60: number;
  days61to90: number;
  days90plus: number;
  overdue: number;
  total: number;
  count: number;
  overdueCount: number;
}

export interface Invoice_Summary {
  currency: Money_Currency & { rate: number };
  payable: Invoice_Ageing_Buckets;
  receivable: Invoice_Ageing_Buckets;
}

export interface Payment_Invoice_Allocation {
  id: string;
  amount: number;
  invoice: {
    id: string;
    number: string;
    direction: Invoice_Direction;
    status: Invoice_Status;
    totalAmount: number;
    paidAmount: number;
    dueDate: string | null;
    currency: Money_Currency;
  };
}

export interface Invoice_Filters {
  direction?: string;
  status?: string;
  supplierId?: string;
  overdue?: string;
  from?: string;
  to?: string;
  q?: string;
}

export interface Invoice_Line_Payload {
  itemId?: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxId?: string;
}

export interface Invoice_Payload {
  direction: Invoice_Direction;
  supplierId: string;
  number: string;
  issueDate: string;
  dueDate?: string | null;
  currencyId?: string;
  status?: 'draft' | 'open';
  notes?: string | null;
  lines: Invoice_Line_Payload[];
}

const clean = (filters: Invoice_Filters) =>
  Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''));

/** A lista paginada das faturas (10 por página) com os filtros. */
export const useCompanyInvoices = (companyId: string | undefined, filters: Invoice_Filters, page: number) =>
  useCompanyResource<{ items: Company_Invoice[]; total: number }>(
    companyId ? End_Points.Company_Invoices_Endpoint(companyId) : null,
    { ...clean(filters), skip: (page - 1) * INVOICES_PAGE_SIZE, take: INVOICES_PAGE_SIZE },
  );

/** As que ainda se podem liquidar de um fornecedor, numa direção (o «Liquida faturas»). */
export const useOpenInvoices = (
  companyId: string | undefined,
  supplierId: string,
  direction: Invoice_Direction | null,
) =>
  useCompanyResource<{ items: Company_Invoice[]; total: number }>(
    companyId && supplierId && direction ? End_Points.Company_Invoices_Endpoint(companyId) : null,
    { openOnly: true, supplierId, direction, take: 100 },
  );

export const useCompanyInvoice = (companyId: string | undefined, invoiceId: string | undefined) =>
  useCompanyResource<Company_Invoice_Detail>(
    companyId && invoiceId ? End_Points.Company_Invoices_Endpoint(companyId, invoiceId) : null,
  );

export const useInvoiceSummary = (companyId: string | undefined) =>
  useCompanyResource<Invoice_Summary>(companyId ? End_Points.Company_Invoices_Endpoint(companyId, 'summary') : null);

export const usePaymentInvoices = (companyId: string | undefined, paymentId: string | undefined) =>
  useCompanyResource<Payment_Invoice_Allocation[]>(
    companyId && paymentId ? End_Points.Company_Invoices_Endpoint(companyId, `by-payment/${paymentId}`) : null,
  );

/** As escritas: cada uma devolve a resposta e lança o erro (quem chama mostra-o). */
export const invoiceApi = {
  create: (companyId: string, payload: Invoice_Payload) =>
    http.post<Company_Invoice>(End_Points.Company_Invoices_Endpoint(companyId), payload).then((r) => r.data),
  update: (companyId: string, invoiceId: string, payload: Partial<Invoice_Payload>) =>
    http
      .patch<Company_Invoice>(End_Points.Company_Invoices_Endpoint(companyId, invoiceId), payload)
      .then((r) => r.data),
  cancel: (companyId: string, invoiceId: string) =>
    http.post(End_Points.Company_Invoices_Endpoint(companyId, `${invoiceId}/cancel`), {}),
  remove: (companyId: string, invoiceId: string) =>
    http.delete(End_Points.Company_Invoices_Endpoint(companyId, invoiceId)),
  allocate: (companyId: string, invoiceId: string, paymentId: string, amount: number) =>
    http.post(End_Points.Company_Invoices_Endpoint(companyId, `${invoiceId}/allocations`), { paymentId, amount }),
  unallocate: (companyId: string, invoiceId: string, allocationId: string) =>
    http.delete(End_Points.Company_Invoices_Endpoint(companyId, `${invoiceId}/allocations/${allocationId}`)),
};

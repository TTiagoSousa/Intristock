import { CompanyAuditInput } from 'src/company/helpers/recordCompanyAudit';

// Uma linha já com as contas feitas (`buildInvoiceLines`): o repositório não faz contas
export interface InvoiceLineInput {
  itemId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  netAmount: number;
  taxId: string | null;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  position: number;
}

export interface InvoiceData {
  direction: string;
  supplierId: string;
  number: string;
  issueDate: Date;
  dueDate: Date | null;
  currencyId: string;
  netAmount: number;
  taxAmount: number;
  totalAmount: number;
  status: string;
  notes: string | null;
  softwareId: string | null;
}

/**
 * O que acompanha cada escrita, na mesma transação: as datas que ela toca (o fecho de períodos,
 * `assertPeriodOpen`) e a linha do registo de alterações (`recordCompanyAudit`; o `after` e o
 * `entityId` põe-nos o repositório quando não vêm).
 */
export interface InvoiceWriteGuard {
  periodDates: Array<Date | string | null | undefined>;
  audit: Omit<CompanyAuditInput, 'entityId' | 'after'> & {
    entityId?: string;
    after?: Record<string, unknown> | null;
  };
}

export interface InvoiceListFilters {
  direction?: string;
  status?: string;
  supplierId?: string;
  overdue?: boolean;
  openOnly?: boolean;
  from?: Date;
  to?: Date;
  q?: string;
  today: Date;
}

// O que muda numa edição; `lines` substitui as linhas (só sem nada pago)
export interface InvoiceChange {
  data: Partial<InvoiceData>;
  lines?: InvoiceLineInput[];
  // Mexe no que só muda sem alocações (direção, fornecedor, moeda, linhas)
  needsUnpaid: boolean;
}

export interface CompanyInvoiceRepository {
  create(
    companyId: string,
    createdById: string,
    data: InvoiceData,
    lines: InvoiceLineInput[],
    guard: InvoiceWriteGuard,
  ): Promise<unknown>;
  update(
    companyId: string,
    id: string,
    change: InvoiceChange,
    guard: InvoiceWriteGuard,
  ): Promise<unknown>;
  findDetail(companyId: string, id: string): Promise<unknown>;
  findPage(
    companyId: string,
    filters: InvoiceListFilters,
    pagination: { skip: number; take: number },
  ): Promise<{ items: unknown[]; total: number }>;
}

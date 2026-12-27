import { CompanyAuditInput } from 'src/company/helpers/recordCompanyAudit';

export interface BudgetData {
  name: string;
  paymentType: string;
  periodStart: Date;
  periodEnd: Date;
  scope: string;
  supplierId: string | null;
  supplierGroupId: string | null;
  softwareId: string | null;
  amount: number;
}

export type BudgetAudit = Omit<
  CompanyAuditInput,
  'entityId' | 'before' | 'after'
>;

export interface CompanyBudgetRepository {
  create(
    companyId: string,
    createdById: string,
    data: BudgetData,
    audit: BudgetAudit,
  ): Promise<unknown>;
  update(id: string, data: BudgetData, audit: BudgetAudit): Promise<unknown>;
  delete(id: string, audit: BudgetAudit): Promise<void>;
}

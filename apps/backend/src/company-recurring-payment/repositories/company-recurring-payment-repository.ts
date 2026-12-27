import { CompanyAuditInput } from 'src/company/helpers/recordCompanyAudit';

export interface RecurringPaymentData {
  name: string;
  paymentType: string;
  supplierId: string | null;
  amount: number;
  currencyId: string;
  fromBankAccountId: string | null;
  toBankAccountId: string | null;
  intervalMonths: number;
  dayOfMonth: number;
  startDate: Date;
  endDate: Date | null;
  softwareId: string | null;
  softwareCategory: string | null;
  status: string;
  notes: string | null;
}

export type RecurringAudit = Omit<
  CompanyAuditInput,
  'entityId' | 'before' | 'after'
>;

export interface CompanyRecurringPaymentRepository {
  create(
    companyId: string,
    createdById: string,
    data: RecurringPaymentData,
    audit: RecurringAudit,
  ): Promise<unknown>;
  update(
    id: string,
    data: Partial<RecurringPaymentData>,
    audit: RecurringAudit,
  ): Promise<unknown>;
  delete(id: string, audit: RecurringAudit): Promise<void>;
}

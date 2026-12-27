import { Company, Currency } from 'src/generated/prisma/client/client';
import { CompanyAuditInput } from 'src/company/helpers/recordCompanyAudit';

export type GroupCompanyRow = Pick<
  Company,
  'id' | 'name' | 'slug' | 'parentId' | 'status' | 'currencyId'
> & {
  currency: Currency;
};

export interface GroupPaymentRow {
  companyId: string;
  amount: unknown;
  exchangeRate: unknown;
  paymentDate: Date;
  paymentType: string;
  supplier: { name: string; platform: { name: string } | null } | null;
}

export interface CompanyGroupRepository {
  findParentId(companyId: string): Promise<string | null | undefined>;
  setParent(
    companyId: string,
    parentId: string | null,
    audit: Omit<CompanyAuditInput, 'companyId'>,
  ): Promise<Company>;
  findCompany(companyId: string): Promise<GroupCompanyRow | null>;
  findChildren(parentId: string): Promise<GroupCompanyRow[]>;
  findGroupPayments(
    companyIds: string[],
    from: Date,
    until: Date,
  ): Promise<GroupPaymentRow[]>;
}

import type { CompanyPaymentsFilters } from '../../../../Hooks/Companies/useCompanyPayments';

// Os filtros que vão no endereço (`?from=…&status=…`), pela ordem em que aparecem
export const PAYMENT_FILTER_KEYS = [
  'q',
  'from',
  'to',
  'paymentType',
  'status',
  'supplierId',
  'supplierGroupId',
  'bankAccountId',
  'currencyId',
  'softwareId',
  'sort',
] as const satisfies readonly (keyof CompanyPaymentsFilters)[];

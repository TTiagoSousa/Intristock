import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  useCompanySupplierGroupOptions,
  useCompanySupplierOptions,
} from '../../../../Hooks/Companies/useCompanyOptions';
import { useCompanyBankAccounts } from '../../../../Hooks/Companies/useCompanyBankAccounts';
import { useSoftwareList } from '../../../../Hooks/Companies/useSoftware';
import type { CompanyPaymentsFilters } from '../../../../Hooks/Companies/useCompanyPayments';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import { PAYMENT_FILTER_KEYS } from './paymentFilters';

const SORTS = ['date_desc', 'date_asc', 'amount_desc', 'amount_asc'] as const;
const STATUSES = ['completed', 'draft', 'cancelled'] as const;
const TYPES = ['pay', 'receive', 'internal_transfer'] as const;

// A pesquisa só segue depois de se parar de escrever
const SEARCH_DELAY_MS = 400;

interface Payments_Filters_Props {
  companyId: string;
  filters: CompanyPaymentsFilters;
  onChange: (next: CompanyPaymentsFilters) => void;
}

/**
 * Os filtros da lista dos pagamentos, no estilo dos do Resumo: as datas, o
 * tipo, o estado, o fornecedor e o grupo, a conta, a moeda, o software (com o
 * módulo ligado), a ordem e a pesquisa. Ficam no endereço (quem o partilha ou
 * volta atrás vê a mesma lista) e é o backend que filtra.
 */
const Payments_Filters = ({ companyId, filters, onChange }: Payments_Filters_Props) => {
  const { t } = useTranslation();
  const { suppliers } = useCompanySupplierOptions(companyId);
  const { groups } = useCompanySupplierGroupOptions(companyId);
  const { bankAccounts } = useCompanyBankAccounts(companyId);
  const { currencies } = useCurrency();
  const { activeModules } = useCompany();
  const softwareOn = activeModules.some((item) => item.module.name === 'software');
  const { data: softwareList } = useSoftwareList(softwareOn ? companyId : undefined);

  const [search, setSearch] = useState(filters.q ?? '');
  // Outro endereço (voltar atrás, limpar): a caixa acompanha
  const [seenQ, setSeenQ] = useState(filters.q ?? '');
  if ((filters.q ?? '') !== seenQ) {
    setSeenQ(filters.q ?? '');
    setSearch(filters.q ?? '');
  }
  useEffect(() => {
    if (search === (filters.q ?? '')) return;
    const timer = setTimeout(() => onChange({ ...filters, q: search }), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const set = (key: keyof CompanyPaymentsFilters, value: string | number) =>
    onChange({ ...filters, [key]: String(value) });

  const all = { value: '', label: t('purchasesDashboard.all') };
  const filtered = PAYMENT_FILTER_KEYS.some((key) => key !== 'sort' && filters[key]);

  return (
    <div className="Payments_Filters">
      <div className="Payments_Filter Wide">
        <label className="Eyebrow" htmlFor="payments-filter-q">{t('payments.filters.search')}</label>
        <Global_Input
          id="payments-filter-q"
          type="search"
          value={search}
          placeholder={t('payments.filters.searchPlaceholder')}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>

      <div className="Payments_Filter Payments_Range">
        <label className="Eyebrow" htmlFor="payments-filter-from">{t('payments.filters.dates')}</label>
        <div className="Payments_Range_Fields">
          <Global_Input
            id="payments-filter-from"
            type="date"
            value={filters.from ?? ''}
            onChange={(event) => set('from', event.target.value)}
          />
          <span className="Payments_Range_Sep">{t('purchasesDashboard.rangeTo')}</span>
          <Global_Input
            id="payments-filter-to"
            ariaLabel={t('payments.filters.dateEnd')}
            type="date"
            value={filters.to ?? ''}
            onChange={(event) => set('to', event.target.value)}
          />
        </div>
      </div>

      <div className="Payments_Filter">
        <label className="Eyebrow" htmlFor="payments-filter-type">{t('payments.filters.type')}</label>
        <Global_Dropdown
          id="payments-filter-type"
          value={filters.paymentType ?? ''}
          onChange={(value) => set('paymentType', value)}
          options={[all, ...TYPES.map((type) => ({ value: type, label: t(`payments.type_${type}`) }))]}
        />
      </div>

      <div className="Payments_Filter">
        <label className="Eyebrow" htmlFor="payments-filter-status">{t('payments.filters.status')}</label>
        <Global_Dropdown
          id="payments-filter-status"
          value={filters.status ?? ''}
          onChange={(value) => set('status', value)}
          options={[all, ...STATUSES.map((status) => ({ value: status, label: t(`payments.status_${status}`) }))]}
        />
      </div>

      <div className="Payments_Filter Wide">
        <label className="Eyebrow" htmlFor="payments-filter-supplier">{t('purchasesDashboard.filterSupplier')}</label>
        <Global_Dropdown
          id="payments-filter-supplier"
          searchable
          value={filters.supplierId ?? ''}
          onChange={(value) => set('supplierId', value)}
          options={[all, ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
        />
      </div>

      <div className="Payments_Filter Wide">
        <label className="Eyebrow" htmlFor="payments-filter-group">{t('purchasesDashboard.filterGroup')}</label>
        <Global_Dropdown
          id="payments-filter-group"
          value={filters.supplierGroupId ?? ''}
          onChange={(value) => set('supplierGroupId', value)}
          options={[all, ...groups.map((group) => ({ value: group.id, label: group.name }))]}
        />
      </div>

      <div className="Payments_Filter Wide">
        <label className="Eyebrow" htmlFor="payments-filter-account">{t('payments.filters.bankAccount')}</label>
        <Global_Dropdown
          id="payments-filter-account"
          value={filters.bankAccountId ?? ''}
          onChange={(value) => set('bankAccountId', value)}
          options={[
            all,
            ...bankAccounts.map((account) => {
              const code = currencies.find((currency) => currency.id === account.currencyId)?.shortCode;
              return { value: account.id, label: code ? `${account.name} · ${code}` : account.name };
            }),
          ]}
        />
      </div>

      <div className="Payments_Filter">
        <label className="Eyebrow" htmlFor="payments-filter-currency">{t('payments.filters.currency')}</label>
        <Global_Dropdown
          id="payments-filter-currency"
          value={filters.currencyId ?? ''}
          onChange={(value) => set('currencyId', value)}
          options={[all, ...currencies.map((currency) => ({ value: currency.id, label: currency.shortCode }))]}
        />
      </div>

      {softwareOn && (softwareList?.length ?? 0) > 0 && (
        <div className="Payments_Filter Wide">
          <label className="Eyebrow" htmlFor="payments-filter-software">{t('payments.filters.software')}</label>
          <Global_Dropdown
            id="payments-filter-software"
            value={filters.softwareId ?? ''}
            onChange={(value) => set('softwareId', value)}
            options={[all, ...(softwareList ?? []).map((software) => ({ value: software.id, label: software.name }))]}
          />
        </div>
      )}

      <div className="Payments_Filter">
        <label className="Eyebrow" htmlFor="payments-filter-sort">{t('payments.filters.sort')}</label>
        <Global_Dropdown
          id="payments-filter-sort"
          value={filters.sort || 'date_desc'}
          onChange={(value) => set('sort', value === 'date_desc' ? '' : value)}
          options={SORTS.map((sort) => ({ value: sort, label: t(`payments.filters.sort_${sort}`) }))}
        />
      </div>

      {filtered && (
        <button
          type="button"
          className="Payments_Clear"
          onClick={() => onChange(filters.sort ? { sort: filters.sort } : {})}
        >
          {t('purchasesDashboard.clear')}
        </button>
      )}
    </div>
  );
};

export default Payments_Filters;

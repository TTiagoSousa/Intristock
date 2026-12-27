import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { useCompanySupplierOptions } from '../../../../Hooks/Companies/useCompanyOptions';
import {
  INVOICE_DIRECTIONS,
  INVOICE_STATUSES,
  INVOICES_PAGE_SIZE,
  useCompanyInvoices,
  useInvoiceSummary,
  type Invoice_Filters,
} from '../../../../Hooks/Companies/useCompanyInvoices';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import Invoice_Status_Pill from './Invoice_Status_Pill';
import Invoice_Ageing from './Invoice_Ageing';
import './Company_Invoices.scss';

/**
 * As faturas da empresa, a pagar (dos fornecedores) e a receber (dos clientes): a antiguidade do
 * que está em aberto por cima e a lista com os filtros (10 por página). Cada linha abre a página
 * da fatura.
 */
const Company_Invoices = () => {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { company, can, loading: loadingCompany } = useCompany();
  const { formatIn } = useCurrencyFormat();
  const [filters, setFilters] = useState<Invoice_Filters>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { suppliers } = useCompanySupplierOptions(company?.id);
  const { data, error, loading } = useCompanyInvoices(company?.id, filters, page);
  const { data: summary } = useInvoiceSummary(company?.id);

  useBreadcrumbSegmentLabel(slug, company?.name);

  // A pesquisa espera que se pare de escrever
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search.trim() ? current : { ...current, q: search.trim() }));
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  if (loadingCompany || !company) {
    return (
      <div className="Company_Invoices">
        <span className="Empty_Message">{loadingCompany ? t('common.loading') : t('companies.notFound')}</span>
      </div>
    );
  }

  const locale = localeOf(i18n.language);
  const base = `/Companies/${company.slug}/compras/faturas`;
  const set = (key: keyof Invoice_Filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const all = { value: '', label: t('invoices.filters.all') };
  const filtered = Object.values(filters).some(Boolean);
  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  return (
    <div className="Company_Invoices">
      {summary && <Invoice_Ageing summary={summary} />}

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('invoices.title')}</span>
            <span className="Card_Subtitle">{t('invoices.count', { count: total })}</span>
          </div>
          <div className="Card_Header_Action">
            {can('invoices.create') && (
              <Simple_Button text={t('invoices.add')} onClick={() => navigate(`${base}/nova`)} />
            )}
          </div>
        </div>

        <div className="Card_Filters">
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-q">
              {t('invoices.filters.search')}
            </label>
            <Global_Input
              id="invoices-filter-q"
              type="search"
              value={search}
              placeholder={t('invoices.filters.searchPlaceholder')}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-direction">
              {t('invoices.direction')}
            </label>
            <Global_Dropdown
              id="invoices-filter-direction"
              value={filters.direction ?? ''}
              onChange={(value) => set('direction', String(value))}
              options={[
                all,
                ...INVOICE_DIRECTIONS.map((value) => ({ value, label: t(`invoices.direction_${value}`) })),
              ]}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-status">
              {t('invoices.status')}
            </label>
            <Global_Dropdown
              id="invoices-filter-status"
              value={filters.status ?? ''}
              onChange={(value) => set('status', String(value))}
              options={[all, ...INVOICE_STATUSES.map((value) => ({ value, label: t(`invoices.status_${value}`) }))]}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-supplier">
              {t('invoices.supplier')}
            </label>
            <Global_Dropdown
              id="invoices-filter-supplier"
              value={filters.supplierId ?? ''}
              searchable
              onChange={(value) => set('supplierId', String(value))}
              options={[all, ...suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }))]}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-overdue">
              {t('invoices.filters.due')}
            </label>
            <Global_Dropdown
              id="invoices-filter-overdue"
              value={filters.overdue ?? ''}
              onChange={(value) => set('overdue', String(value))}
              options={[all, { value: 'true', label: t('invoices.filters.onlyOverdue') }]}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-from">
              {t('invoices.filters.from')}
            </label>
            <Global_Input
              id="invoices-filter-from"
              type="date"
              value={filters.from ?? ''}
              onChange={(event) => set('from', event.target.value)}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="invoices-filter-to">
              {t('invoices.filters.to')}
            </label>
            <Global_Input
              id="invoices-filter-to"
              type="date"
              value={filters.to ?? ''}
              onChange={(event) => set('to', event.target.value)}
            />
          </div>
          {filtered && (
            <div className="Card_Filter Auto">
              <Simple_Button
                text={t('invoices.filters.clear')}
                variant="Ghost"
                small
                auto
                onClick={() => {
                  setFilters({});
                  setSearch('');
                  setPage(1);
                }}
              />
            </div>
          )}
        </div>

        {error ? (
          <span className="Empty_Message">{error}</span>
        ) : !data && loading ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : items.length === 0 ? (
          <div className="Card_Body">
            <div className="Empty_State">
              <span className="Empty_State_Title">{t(filtered ? 'invoices.emptyFiltered' : 'invoices.empty')}</span>
              {!filtered && <span className="Empty_State_Text">{t('invoices.emptyHint')}</span>}
            </div>
          </div>
        ) : (
          <>
            <div className={`Page_Table_Scroll ${loading ? 'Loading' : ''}`}>
              <table className="Page_Table">
                <thead>
                  <tr>
                    <th>{t('invoices.number')}</th>
                    <th>{t('invoices.supplier')}</th>
                    <th>{t('invoices.issueDate')}</th>
                    <th>{t('invoices.dueDate')}</th>
                    <th className="Right">{t('invoices.total')}</th>
                    <th className="Right">{t('invoices.outstanding')}</th>
                    <th>{t('invoices.status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((invoice) => (
                    <tr
                      key={invoice.id}
                      className="Invoice_Row Clickable"
                      tabIndex={0}
                      onKeyDown={activateOnKey}
                      onClick={() => navigate(`${base}/${invoice.id}`)}
                    >
                      <td>
                        {invoice.number}
                        <span className="Invoice_Sub">{t(`invoices.direction_${invoice.direction}`)}</span>
                      </td>
                      <td>{invoice.supplier?.name ?? '—'}</td>
                      <td className="Numeric Left">{formatDateOnly(invoice.issueDate, locale)}</td>
                      <td className="Numeric Left">
                        {invoice.dueDate ? formatDateOnly(invoice.dueDate, locale) : '—'}
                        {invoice.overdue && (
                          <span className="Invoice_Sub">
                            {t('invoices.daysOverdue', { count: invoice.daysOverdue })}
                          </span>
                        )}
                      </td>
                      <td className="Numeric">{formatIn(invoice.totalAmount, invoice.currency)}</td>
                      <td className="Numeric">
                        {invoice.outstanding > 0 ? formatIn(invoice.outstanding, invoice.currency) : '—'}
                      </td>
                      <td>
                        <Invoice_Status_Pill status={invoice.status} overdue={invoice.overdue} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Global_Pagination
              page={page}
              totalPages={Math.max(1, Math.ceil(total / INVOICES_PAGE_SIZE))}
              onPageChange={setPage}
              totalItems={total}
              pageSize={INVOICES_PAGE_SIZE}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default Company_Invoices;

import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import { useCompanyGroup } from '../../../../Hooks/Companies/useCompanyGroup';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import Month_Chart, { type Month_Chart_Series } from '../../../../Components/Charts/Month_Chart/Month_Chart';
import { localeOf } from '../../../../utils/locale';
import './Company_Group.scss';

// Os períodos que se escolhem, em meses para trás (o atual incluído)
const PERIODS = [6, 12, 24] as const;

/**
 * As contas do grupo: a empresa-mãe e as filiais, cada uma com as receitas e as despesas do
 * período na moeda da mãe, e o total do grupo sem os pagamentos entre as empresas dele (que se
 * reconhecem pelo nome do fornecedor). As contas são do backend.
 */
const Company_Group = () => {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const { companies, loading } = useCompanies();
  const company = companies.find((item) => item.slug === slug);
  const [months, setMonths] = useState<number>(12);
  const { data, error } = useCompanyGroup(company?.id, months);
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);

  useBreadcrumbSegmentLabel(slug, company?.name);

  if (loading) return <div className="Company_Group"><span className="Company_Group_Message">{t('common.loading')}</span></div>;
  if (!company) return <div className="Company_Group"><span className="Company_Group_Message">{t('companies.notFound')}</span></div>;

  const currency = data?.currency ?? company.currency;
  const format = (value: number) => `${value < 0 ? '-' : ''}${formatIn(Math.abs(value), currency)}`;
  const compact = (value: number) =>
    new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);
  const monthDate = (month: string) => new Date(`${month}-01T00:00:00Z`);
  const shortLabel = (month: string) =>
    `${monthDate(month).toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' }).replace('.', '')} ${month.slice(2, 4)}`;
  const longLabel = (month: string) =>
    monthDate(month).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const netClass = (value: number) => (value < 0 ? 'Group_Net Negative' : 'Group_Net Positive');

  const series: Month_Chart_Series[] = data
    ? [
        { id: 'receive', name: t('companyGroup.receive'), values: data.months.map((m) => m.receive), colorToken: '--company-group-receive' },
        { id: 'pay', name: t('companyGroup.pay'), values: data.months.map((m) => m.pay), colorToken: '--company-group-pay' },
      ]
    : [];
  const excludedCount = data?.companies.reduce((total, row) => total + row.excluded.count, 0) ?? 0;

  return (
    <div className="Company_Group">
      <div className="Page_Head">
        <div>
          <h1>{t('companyGroup.title')}</h1>
          <div className="Page_Head_Sub">
            {t('companyGroup.subtitle', { name: company.name, currency: currency.shortCode })}
          </div>
        </div>
        <div className="Tabs" role="group" aria-label={t('companyGroup.period')}>
          {PERIODS.map((period) => (
            <button
              key={period}
              type="button"
              className={months === period ? 'Active' : ''}
              aria-pressed={months === period}
              onClick={() => setMonths(period)}
            >
              {t('purchasesDashboard.months', { count: period })}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <span className="Company_Group_Message">{error}</span>
      ) : !data ? (
        <span className="Company_Group_Message">{t('common.loading')}</span>
      ) : (
        <>
          <div className="Card">
            <div className="Card_Header">
              <div className="Card_Header_Text">
                <span className="Card_Title">{t('companyGroup.chartTitle')}</span>
                <span className="Card_Subtitle">
                  {t('purchasesDashboard.summaryBoth', {
                    receive: format(data.totals.receive),
                    pay: format(data.totals.pay),
                    net: format(data.totals.net),
                  })}
                </span>
              </div>
            </div>
            <div className="Company_Group_Chart">
              <Month_Chart
                kind="bars"
                categories={data.months.map((m) => shortLabel(m.month))}
                labels={data.months.map((m) => longLabel(m.month))}
                series={series}
                format={format}
                compact={compact}
              />
            </div>
          </div>

          <div className="Card">
            <div className="Card_Header">
              <div className="Card_Header_Text">
                <span className="Card_Title">{t('companyGroup.companiesTitle')}</span>
                <span className="Card_Subtitle">
                  {t('companyGroup.excludedHint', { count: excludedCount })}
                  {data.hiddenCount > 0 && ` · ${t('companyGroup.hidden', { count: data.hiddenCount })}`}
                  {data.estimatedRates > 0 && ` · ${t('companyGroup.estimated', { count: data.estimatedRates })}`}
                </span>
              </div>
            </div>
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('companyGroup.company')}</th>
                    <th>{t('companyGroup.currency')}</th>
                    <th className="Right">{t('companyGroup.receive')}</th>
                    <th className="Right">{t('companyGroup.pay')}</th>
                    <th className="Right">{t('companyGroup.net')}</th>
                    <th className="Right">{t('companyGroup.excluded')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.companies.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link to={`/Companies/${row.slug}`}>{row.name}</Link>
                        {row.isParent && <span className="Pill Group_Parent_Pill">{t('companyGroup.parent')}</span>}
                      </td>
                      <td className="Num">{row.currency.shortCode}</td>
                      <td className="Num Right">{format(row.totals.receive)}</td>
                      <td className="Num Right">{format(row.totals.pay)}</td>
                      <td className={`Num Right ${netClass(row.totals.net)}`}>{format(row.totals.net)}</td>
                      <td
                        className="Num Right"
                        title={row.excluded.count ? t('companyGroup.excludedTitle', {
                          receive: format(row.excluded.receive),
                          pay: format(row.excluded.pay),
                        }) : undefined}
                      >
                        {row.excluded.count}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>{t('companyGroup.total')}</td>
                    <td className="Num">{currency.shortCode}</td>
                    <td className="Num Right">{format(data.totals.receive)}</td>
                    <td className="Num Right">{format(data.totals.pay)}</td>
                    <td className={`Num Right ${netClass(data.totals.net)}`}>{format(data.totals.net)}</td>
                    <td className="Num Right">{excludedCount}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div className="Card">
            <div className="Card_Header">
              <div className="Card_Header_Text">
                <span className="Card_Title">{t('companyGroup.monthsTitle')}</span>
              </div>
            </div>
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('companyGroup.month')}</th>
                    {data.companies.map((row) => (
                      <th key={row.id} className="Right">{row.name}</th>
                    ))}
                    <th className="Right">{t('companyGroup.total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.months.map((month, index) => (
                    <tr key={month.month}>
                      <td>{longLabel(month.month)}</td>
                      {data.companies.map((row) => (
                        <td key={row.id} className={`Num Right ${netClass(row.months[index]?.net ?? 0)}`}>
                          {format(row.months[index]?.net ?? 0)}
                        </td>
                      ))}
                      <td className={`Num Right ${netClass(month.net)}`}>{format(month.net)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default Company_Group;

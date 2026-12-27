import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import { PRODUCTION_STATUSES, useCompanyProductions } from '../../../../Hooks/Companies/useCompanyProductions';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import { localeOf } from '../../../../utils/locale';
import { formatDateOnly } from '../../../../utils/dates';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import './Company_Production.scss';

// As produções da empresa: o que se fez, quando, a que custo. Cada linha abre a dela.
const Company_Productions = () => {
  const { slug } = useParams();
  const { companies } = useCompanies();
  const { can } = useCompany();
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const navigate = useNavigate();
  const [status, setStatus] = useState('');

  const company = companies.find((item) => item.slug === slug);
  const { productions, page, setPage, total, totalPages, pageSize, loading } = useCompanyProductions(
    company?.id,
    status,
  );

  useBreadcrumbSegmentLabel(slug, company?.name);

  const money = (value: string | null, decimals = 2) =>
    value === null ? '—' : formatIn(Number(value), company?.currency, decimals);
  const basePath = `/Companies/${slug}/producao`;

  return (
    <div className="Company_Production">
      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('production.listTitle')}</span>
            <span className="Card_Subtitle">{loading ? ' ' : t('production.count', { count: total })}</span>
          </div>
          <div className="Card_Header_Action">
            {can('production.create') && (
              <Simple_Button text={t('production.create')} onClick={() => navigate(`${basePath}/new-production`)} />
            )}
          </div>
        </div>

        <div className="Card_Filters">
          <div className="Card_Filter">
            <span className="Eyebrow">{t('production.filterStatus')}</span>
            <Global_Dropdown
              id="production-status"
              value={status}
              onChange={(value) => setStatus(String(value))}
              options={[
                { value: '', label: t('production.filterAll') },
                ...PRODUCTION_STATUSES.map((value) => ({ value, label: t(`production.status_${value}`) })),
              ]}
            />
          </div>
        </div>

        {loading ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : productions.length === 0 ? (
          <span className="Empty_Message">{t('production.empty')}</span>
        ) : (
          <>
            <div className="Page_Table_Scroll">
              <table className="Page_Table">
                <thead>
                  <tr>
                    <th>{t('production.columnDate')}</th>
                    <th>{t('production.columnOutput')}</th>
                    <th className="Right">{t('production.columnQuantity')}</th>
                    <th className="Right">{t('production.columnInputs')}</th>
                    <th className="Right">{t('production.columnMachines')}</th>
                    <th className="Right">{t('production.columnTotalCost')}</th>
                    <th className="Right">{t('production.columnUnitCost')}</th>
                    <th>{t('production.columnStatus')}</th>
                  </tr>
                </thead>
                <tbody>
                  {productions.map((row) => (
                    <tr
                      key={row.id}
                      className="Clickable"
                      tabIndex={0}
                      onKeyDown={activateOnKey}
                      onClick={() => navigate(`${basePath}/${row.id}`)}
                    >
                      <td className="Numeric Left">{formatDateOnly(row.date, localeOf(i18n.language))}</td>
                      <td className="Production_Name">{row.outputItem.name}</td>
                      <td className="Amount">
                        {Number(row.outputQuantity)} {row.outputItem.stockUnit ?? ''}
                      </td>
                      <td className="Amount">{row.inputsCount}</td>
                      <td className="Amount">{row.machinesCount}</td>
                      <td className="Amount">{row.status === 'draft' ? '—' : money(row.totalCost)}</td>
                      <td className="Amount">{row.status === 'draft' ? '—' : money(row.unitCost, 4)}</td>
                      <td>
                        <span className={`Production_Status ${row.status}`}>
                          {t(`production.status_${row.status}`)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Global_Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              totalItems={total}
              pageSize={pageSize}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default Company_Productions;

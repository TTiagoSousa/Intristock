import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import { useCompanyStock } from '../../../../Hooks/Companies/useCompanyStock';
import { useCompanyItemOptions } from '../../../../Hooks/Companies/useCompanyOptions';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Export_Csv_Button from '../../../../Components/Buttons/Export_Csv_Button/Export_Csv_Button';
import { End_Points } from '../../../../Service/endPoints';
import './Company_Stock_Balance.scss';
import { localeOf } from '../../../../utils/locale';
import { formatDateOnly, localToday } from '../../../../utils/dates';
import { activateOnKey } from '../../../../utils/rowKeyboard';

// Quanto há de cada item e quanto vale (hoje ou num dia escolhido, `?asOf=`).
// O porquê de cada quantidade está nos movimentos — daí cada linha levar lá,
// já filtrada.
const Company_Stock_Balance = () => {
  const { slug } = useParams();
  const { companies } = useCompanies();
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const navigate = useNavigate();

  const company = companies.find((item) => item.slug === slug);
  // O dia do saldo fica no endereço; sem ele, o de hoje com tudo
  const [searchParams, setSearchParams] = useSearchParams();
  const asOf = searchParams.get('asOf') ?? '';
  const chooseAsOf = (value: string) =>
    setSearchParams(value ? { asOf: value } : {}, { replace: true });
  const {
    balance,
    balancePage,
    setBalancePage,
    balanceTotal,
    balanceTotalPages,
    // O valor de tudo o que está em mão, vindo do backend: somar as dez linhas
    // à vista daria um total que só conta uma parte
    stockValue,
    pageSize,
    loading,
  } = useCompanyStock(company?.id, undefined, asOf);
  const { items } = useCompanyItemOptions(company?.id);

  useBreadcrumbSegmentLabel(slug, company?.name);

  const stockItems = items.filter((item) => item.kind === 'stock');

  // A empresa trabalha só na moeda dela, por isso é nela que estes valores
  // estão — não na que estiver escolhida nas definições, que é preferência de
  // quem está a ver e não muda o que o número é.
  const money = (value: number, decimals = 2) => formatIn(value, company?.currency, decimals);


  return (
    <div className="Company_Stock_Balance">
      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('stock.balanceTitle')}</span>
            <span className="Card_Subtitle">
              {loading ? ' ' : t('stock.balanceCount', { count: balanceTotal })}
              {asOf && ` · ${t('stock.balanceAsOf', { date: formatDateOnly(asOf, localeOf(i18n.language)) })}`}
            </span>
          </div>

          {company && (
            <div className="Card_Header_Export">
              <Export_Csv_Button
                url={`${End_Points.Company_Stock_Balance_Endpoint(company.id)}/export.csv`}
                params={{ asOf }}
                fileName="stock"
                disabled={balanceTotal === 0}
              />
            </div>
          )}

          <div className="Card_Header_Action Stock_As_Of">
            <label className="Eyebrow" htmlFor="stock-balance-as-of">{t('stock.asOf')}</label>
            <Global_Input
              id="stock-balance-as-of"
              type="date"
              value={asOf || localToday()}
              onChange={(event) => chooseAsOf(event.target.value === localToday() ? '' : event.target.value)}
            />
            {asOf && (
              <button type="button" className="Stock_As_Of_Today" onClick={() => chooseAsOf('')}>
                {t('stock.asOfToday')}
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : stockItems.length === 0 ? (
          <span className="Empty_Message">{t('stock.noStockItems')}</span>
        ) : balance.length === 0 ? (
          <span className="Empty_Message">{t('stock.empty')}</span>
        ) : (
          <>
          <div className="Stock_Table_Scroll">
            <table className="Stock_Table">
              <thead>
                <tr>
                  <th>{t('stock.columnItem')}</th>
                  <th className="Right">{t('stock.columnQuantity')}</th>
                  <th className="Right">{t('stock.columnAverageCost')}</th>
                  <th className="Right">{t('stock.columnValue')}</th>
                  <th className="Right">{t('stock.columnMovements')}</th>
                  <th>{t('stock.columnLastMovement')}</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {balance.map((row) => (
                  <tr
                    key={row.itemId}
                    className="Stock_Row"
                    onClick={() =>
                      navigate(`/Companies/${slug}/stock/movimentos?item=${row.itemId}`)
                    } tabIndex={0} onKeyDown={activateOnKey}
                  >
                    <td className="Stock_Item_Name">{row.itemName}</td>
                    <td className={`Amount ${row.quantity < 0 ? 'Stock_Negative' : ''}`}>
                      {row.quantity} {row.stockUnit ?? ''}
                    </td>
                    <td className="Amount">{money(row.averageUnitCost, 4)}</td>
                    <td className="Amount Stock_Value">{money(row.totalValue)}</td>
                    <td className="Amount">{row.movements}</td>
                    <td className="Numeric Left">
                      {row.lastMovementAt ? formatDateOnly(row.lastMovementAt, localeOf(i18n.language)) : '—'}
                    </td>
                    <td className="Right">
                      <span className="Stock_Expand">{t('stock.showItem')}</span>
                    </td>
                  </tr>
                ))}
              </tbody>

              <tfoot>
                <tr>
                  <td colSpan={3}>{t('stock.totalValue')}</td>
                  <td className="Amount Stock_Value">{money(stockValue)}</td>
                  <td colSpan={3}></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <Global_Pagination
            page={balancePage}
            totalPages={balanceTotalPages}
            onPageChange={setBalancePage}
            totalItems={balanceTotal}
            pageSize={pageSize}
          />
          </>
        )}
      </div>
    </div>
  );
};

export default Company_Stock_Balance;

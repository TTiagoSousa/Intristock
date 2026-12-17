import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import { useBrokerAllocations } from '../../../../Hooks/Finances/useBrokerAllocations';
import { formatDay, localeOf } from '../Earnings/earningsLabels';

// O valor do seletor para «fica no da corretora»
const DEFAULT = 'broker';

/**
 * Para que portefólio vai o que a ligação importa: o dinheiro de cada moeda (depósitos, levantamentos, juros,
 * comissões) e cada ação (as compras, as vendas, o dinheiro delas e os dividendos). Sem escolha fica no da corretora.
 * O que já foi importado muda logo, menos as linhas escolhidas à mão nas transações.
 */
const Broker_Allocations = ({ connectionId, platformName }: { connectionId: string; platformName: string }) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { data, error, busy, save } = useBrokerAllocations(connectionId, true);
  const options = [
    { value: DEFAULT, label: t('portfolio.allocationDefault', { platform: platformName }) },
    ...(data?.portfolios ?? []).map((portfolio) => ({ value: portfolio.id, label: portfolio.name })),
  ];
  const quantity = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 8 });
  const pinnedHint = (count: number) => (count ? t('portfolio.allocationPinned', { count }) : null);

  if (error && !data) return <span className="Field_Hint Portfolio_Error">{error}</span>;
  if (!data) return <span className="Portfolio_Muted">{t('common.loading')}</span>;

  return (
    <div className="Broker_Allocations">
      <span className="Field_Hint">{t('portfolio.allocationHint')}</span>
      {data.portfolios.length === 0 && <span className="Field_Hint">{t('portfolio.allocationNoPortfolios')}</span>}
      {error && <span className="Field_Hint Portfolio_Error">{error}</span>}

      <div className="Table_Wrap">
        <table className="Table">
          <thead>
            <tr>
              <th>{t('portfolio.allocationWhat')}</th>
              <th className="Right">{t('portfolio.allocationNow')}</th>
              <th className="Right">
                {data.fromDate
                  ? t('portfolio.allocationRowsSince', { date: formatDay(data.fromDate.slice(0, 10), locale) })
                  : t('portfolio.allocationRows')}
              </th>
              <th>{t('portfolio.allocationGoesTo')}</th>
            </tr>
          </thead>
          <tbody>
            {data.currencies.map((item) => (
              <tr key={item.currencyId}>
                <td>
                  <div className="Broker_Allocation_Name">
                    <span>{t('portfolio.allocationCash', { currency: item.shortCode })}</span>
                    {pinnedHint(item.pinned) && <span className="Portfolio_Muted">{pinnedHint(item.pinned)}</span>}
                  </div>
                </td>
                <td className="Right Num">
                  {item.balance.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {item.shortCode}
                </td>
                <td className="Right Num">{item.transactions}</td>
                <td className="Broker_Allocation_Select">
                  <Global_Dropdown
                    id={`allocation-currency-${item.currencyId}`}
                    value={item.portfolioId ?? DEFAULT}
                    disabled={busy === item.currencyId}
                    options={options}
                    onChange={(value) => void save({ currencyId: item.currencyId }, value === DEFAULT || !value ? null : String(value))}
                  />
                </td>
              </tr>
            ))}
            {data.assets.map((item) => (
              <tr key={item.assetId}>
                <td>
                  <div className="Broker_Allocation_Name">
                    <span>
                      {item.name}
                      {item.ticker && <span className="Portfolio_Muted"> {item.ticker}</span>}
                    </span>
                    {pinnedHint(item.pinned) && <span className="Portfolio_Muted">{pinnedHint(item.pinned)}</span>}
                  </div>
                </td>
                <td className={`Right Num${item.quantity ? '' : ' Portfolio_Muted'}`}>{quantity(item.quantity)}</td>
                <td className="Right Num">{item.transactions}</td>
                <td className="Broker_Allocation_Select">
                  <Global_Dropdown
                    id={`allocation-asset-${item.assetId}`}
                    value={item.portfolioId ?? DEFAULT}
                    disabled={busy === item.assetId}
                    options={options}
                    searchable={options.length > 8}
                    onChange={(value) => void save({ assetId: item.assetId }, value === DEFAULT || !value ? null : String(value))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Broker_Allocations;

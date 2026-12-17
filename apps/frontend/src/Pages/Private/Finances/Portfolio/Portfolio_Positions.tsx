import { useId, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useAllPositions, usePortfolioList, type Holding_Row } from '../../../../Hooks/Finances/usePortfolioInsights';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Platform_Badge from './Platform_Badge';
import { useInsightFormat } from './Insights/useInsightFormat';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import '../Earnings/Earnings.scss';
import './Portfolio.scss';

// Os tipos do filtro (as categorias gerais da distribuição; o imobiliário e o resto vão em «Todos»)
const TYPES = ['', 'securities', 'crypto', 'cash', 'goods'] as const;
type Type_Filter = (typeof TYPES)[number];

// Sem acentos nem maiúsculas, para a pesquisa
const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Tudo o que se tem, de todos os portefólios: cada ativo (o custo médio, o preço, o valor, o ganho, a variação do dia
 * e o peso no total) e o dinheiro de cada moeda, na moeda do topo. Junta o mesmo ativo de vários portefólios numa
 * linha (ou não), filtra por portefólio, tipo e nome; as fechadas só a pedido. Uma linha abre a página do ativo.
 * Os filtros vivem no endereço.
 */
const Portfolio_Positions = () => {
  const { t } = useTranslation();
  const groupId = useId();
  const navigate = useNavigate();
  const { currencies, selectedCurrency } = useCurrency();
  const currencyId = currencies.find((currency) => currency.shortCode === selectedCurrency)?.id ?? '';
  const [searchParams, setSearchParams] = useSearchParams();
  const portfolioId = searchParams.get('portfolio') ?? '';
  const type = (TYPES as readonly string[]).includes(searchParams.get('type') ?? '')
    ? (searchParams.get('type') as Type_Filter)
    : '';
  const search = searchParams.get('q') ?? '';
  // Por omissão um ativo numa linha só; «por portefólio» parte-o
  const merge = searchParams.get('split') !== '1';
  const showClosed = searchParams.get('closed') === '1';
  const setParam = (key: string, value: string) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  const { data, error, retry, stale } = useAllPositions(currencyId, portfolioId, merge);
  const { data: portfolios } = usePortfolioList();
  const code = data?.currency.shortCode ?? selectedCurrency;
  const f = useInsightFormat(code);

  const open = (row: Holding_Row) => row.type === 'cash' || row.quantity !== 0;
  const rows = useMemo(() => {
    const words = fold(search.trim());
    return (data?.rows ?? []).filter(
      (row) =>
        (showClosed || open(row)) &&
        (!type || row.category === type) &&
        (!words ||
          fold([row.asset.name, row.asset.ticker, row.symbol, row.portfolio?.name].filter(Boolean).join(' ')).includes(
            words,
          )),
    );
  }, [data, search, showClosed, type]);
  const closedCount = (data?.rows ?? []).filter((row) => !open(row)).length;
  const openCount = (data?.rows ?? []).filter((row) => row.type === 'position' && row.quantity).length;
  const totals = data?.totals;
  const costPct = totals && totals.cost > 0 ? (totals.gain / totals.cost) * 100 : null;
  const filtered = Boolean(portfolioId || type || search || showClosed || !merge);

  return (
    <div className="Earnings Portfolio_Insight">
      <div className="Portfolio_Stats">
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.totalValue')}</span>
          <span className="Portfolio_Stat_Value Num">{totals ? f.money(totals.value) : '…'}</span>
          <span className="Portfolio_Stat_Sub">{t('portfolio.positionCount', { count: openCount })}</span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.unrealized')}</span>
          <span className={`Portfolio_Stat_Value Num ${f.tone(totals?.gain)}`}>
            {totals ? f.signedMoney(totals.gain) : '…'}
          </span>
          <span className="Portfolio_Stat_Sub Num">
            {costPct === null
              ? t('portfolio.unrealizedHint')
              : t('portfolio.onCost', { pct: f.change(costPct), cost: f.money(totals!.cost) })}
          </span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.today')}</span>
          <span className={`Portfolio_Stat_Value Num ${f.tone(totals?.change)}`}>
            {totals ? f.signedMoney(totals.change) : '…'}
          </span>
          <span className="Portfolio_Stat_Sub">{t('portfolio.todayHint')}</span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.realized')}</span>
          <span className={`Portfolio_Stat_Value Num ${f.tone(totals?.realized)}`}>
            {totals ? f.signedMoney(totals.realized) : '…'}
          </span>
          <span className="Portfolio_Stat_Sub">{t('portfolio.realizedHint')}</span>
        </div>
      </div>

      <div className="Card Earnings_Filter_Card">
        <div className="Earnings_Filters Portfolio_Positions_Filters">
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="positions-search">
              {t('portfolio.searchAsset')}
            </label>
            <Global_Input
              id="positions-search"
              type="search"
              value={search}
              placeholder={t('portfolio.searchAssetPlaceholder')}
              onChange={(event) => setParam('q', event.target.value)}
            />
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="positions-portfolio">
              {t('portfolio.filterPortfolio')}
            </label>
            <Global_Dropdown
              id="positions-portfolio"
              value={portfolioId}
              onChange={(value) => setParam('portfolio', String(value))}
              options={[
                { value: '', label: t('portfolio.all') },
                ...(portfolios ?? []).map((portfolio) => ({ value: portfolio.id, label: portfolio.name })),
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <span className="Eyebrow" id={`${groupId}-type`}>
              {t('portfolio.filterType')}
            </span>
            <div className="Tabs" role="group" aria-labelledby={`${groupId}-type`}>
              {TYPES.map((option) => (
                <button
                  key={option || 'all'}
                  type="button"
                  className={type === option ? 'Active' : ''}
                  aria-pressed={type === option}
                  onClick={() => setParam('type', option)}
                >
                  {option ? t(`portfolio.allocation_${option}`) : t('portfolio.all')}
                </button>
              ))}
            </div>
          </div>
          <div className="Earnings_Filter">
            <span className="Eyebrow" id={`${groupId}-view`}>
              {t('portfolio.positionsView')}
            </span>
            <div className="Tabs" role="group" aria-labelledby={`${groupId}-view`}>
              <button
                type="button"
                className={merge ? 'Active' : ''}
                aria-pressed={merge}
                onClick={() => setParam('split', '')}
              >
                {t('portfolio.viewMerged')}
              </button>
              <button
                type="button"
                className={!merge ? 'Active' : ''}
                aria-pressed={!merge}
                onClick={() => setParam('split', '1')}
              >
                {t('portfolio.viewSplit')}
              </button>
            </div>
          </div>
          {closedCount > 0 && (
            <label className="Portfolio_Check">
              <input
                type="checkbox"
                checked={showClosed}
                onChange={(event) => setParam('closed', event.target.checked ? '1' : '')}
              />
              {t('portfolio.showClosed', { count: closedCount })}
            </label>
          )}
          {filtered && (
            <button
              type="button"
              className="Earnings_Clear"
              onClick={() => setSearchParams(new URLSearchParams(), { replace: true })}
            >
              {t('purchasesDashboard.clear')}
            </button>
          )}
        </div>
      </div>

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('menu.portfolioPositions')}</span>
            <span className="Card_Subtitle">
              {t('portfolio.positionsAllSubtitle', { currency: code })}
              {data?.estimatedRates ? t('finances.ratesEstimated', { count: data.estimatedRates }) : ''}
            </span>
          </div>
        </div>
        <div className={`Earnings_Body${stale ? ' Portfolio_Changing' : ''}`}>
          {error && !data ? (
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('portfolio.loadFailed')}</span>
              <button type="button" className="Portfolio_Link" onClick={retry}>
                {t('portfolio.retry')}
              </button>
            </div>
          ) : !data ? (
            <span className="Earnings_Message">{t('common.loading')}</span>
          ) : rows.length === 0 ? (
            <div className="Empty_State">
              <span className="Empty_State_Title">
                {t(data.rows.length ? 'portfolio.positionsNoMatch' : 'portfolio.positionsEmpty')}
              </span>
            </div>
          ) : (
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('portfolio.assetColumnTicker')}</th>
                    <th className="Right">{t('portfolio.quantity')}</th>
                    <th className="Right">{t('portfolio.averageCost')}</th>
                    <th className="Right">{t('portfolio.lastClose')}</th>
                    <th className="Right">{t('portfolio.value')}</th>
                    <th className="Right">{t('portfolio.unrealized')}</th>
                    <th className="Right">{t('portfolio.today')}</th>
                    <th className="Right">{t('portfolio.weight')}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const clickable = row.type === 'position';
                    const where =
                      row.portfolio?.name ??
                      (row.portfolioCount > 1 ? t('portfolio.inPortfolios', { count: row.portfolioCount }) : null);
                    return (
                      <tr
                        key={row.key}
                        className={[open(row) ? '' : 'Portfolio_Closed', clickable ? 'Clickable' : ''].join(' ').trim()}
                        onClick={clickable ? () => navigate(`/Portefolio/ativo/${row.asset.id}`) : undefined}
                        tabIndex={clickable ? 0 : undefined}
                        onKeyDown={clickable ? activateOnKey : undefined}
                      >
                        <td>
                          <span className="Portfolio_Asset_Cell">
                            {row.portfolio && !merge && <Platform_Badge platform={row.portfolio.platform} />}
                            <span>
                              <span className="Earnings_Strong">{row.asset.name}</span>
                              <span className="Earnings_Sub">
                                {[
                                  row.asset.ticker ?? row.symbol,
                                  row.type === 'cash' ? t('portfolio.allocation_cash') : null,
                                  where,
                                  open(row) ? null : t('portfolio.closedPosition'),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </span>
                          </span>
                        </td>
                        <td className="Right Num">{row.type === 'cash' ? '—' : f.quantity(row.quantity)}</td>
                        <td className="Right Num">
                          {row.averageCost === null ? '—' : f.money(row.averageCost)}
                          {row.native.averageCost !== null && row.native.averageCostCurrency.shortCode !== code && (
                            <span className="Earnings_Sub">
                              {f.money(row.native.averageCost, row.native.averageCostCurrency)}
                            </span>
                          )}
                        </td>
                        <td className="Right Num">
                          {row.type === 'cash'
                            ? '—'
                            : row.close !== null
                              ? f.money(row.close)
                              : row.goods
                                ? t('goods.valuedLabel')
                                : t('portfolio.noPrice')}
                          {row.native.close !== null && row.native.currency.shortCode !== code && (
                            <span className="Earnings_Sub">{f.money(row.native.close, row.native.currency)}</span>
                          )}
                        </td>
                        <td className="Right Num">{open(row) ? f.money(row.value) : '—'}</td>
                        <td className={`Right Num ${f.tone(open(row) ? row.gain : row.realized)}`}>
                          {open(row) ? (
                            row.type === 'cash' ? (
                              '—'
                            ) : (
                              <>
                                {f.signedMoney(row.gain)}
                                {row.gainPct !== null && <span className="Earnings_Sub">{f.change(row.gainPct)}</span>}
                              </>
                            )
                          ) : (
                            <>
                              {f.signedMoney(row.realized)}
                              <span className="Earnings_Sub">{t('portfolio.realized')}</span>
                            </>
                          )}
                        </td>
                        <td className={`Right Num ${f.tone(row.changePct)}`}>
                          {row.changePct === null || !open(row) ? (
                            '—'
                          ) : (
                            <>
                              {f.change(row.changePct)}
                              {row.change !== null && <span className="Earnings_Sub">{f.signedMoney(row.change)}</span>}
                            </>
                          )}
                        </td>
                        <td className="Right Num">{open(row) ? f.share(row.share) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Portfolio_Positions;

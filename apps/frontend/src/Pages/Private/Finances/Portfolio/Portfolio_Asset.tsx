import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useDayRates } from '../../../../Hooks/Finances/useDayRates';
import { useAssetDetail } from '../../../../Hooks/Finances/usePortfolioInsights';
import { EMPTY_TRANSACTION_FILTERS, usePortfolioTransactions } from '../../../../Hooks/Finances/usePersonalPortfolio';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Platform_Badge from './Platform_Badge';
import Goods_Popover from './Goods/Goods_Popover';
import Asset_Chart from './Insights/Asset_Chart';
import { useInsightFormat } from './Insights/useInsightFormat';
import { Transaction_Amount } from './Transaction_Amount';
import { timeOf } from './transactionTime';
import '../Earnings/Earnings.scss';
import './Portfolio.scss';

// As últimas transações do ativo; o resto na lista das Transações, já filtrada
const RECENT_TRANSACTIONS = 10;

/**
 * Um ativo: o gráfico de velas do mercado de onde vem o preço (com as compras e as vendas marcadas), quanto se tem
 * (a quantidade, o custo médio, o ganho, os dividendos), em que portefólios e as últimas transações dele. Uma mota
 * abre também o painel dela (as avaliações).
 */
const Portfolio_Asset = () => {
  const { assetId = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { currencies, selectedCurrency } = useCurrency();
  const currencyId = currencies.find((currency) => currency.shortCode === selectedCurrency)?.id ?? '';
  const { data, error, retry } = useAssetDetail(assetId, currencyId);
  const [goodsOpen, setGoodsOpen] = useState(false);
  const code = data?.currency.shortCode ?? selectedCurrency;
  const f = useInsightFormat(code);
  useBreadcrumbSegmentLabel(assetId, data?.asset.name);

  const filters = useMemo(() => ({ ...EMPTY_TRANSACTION_FILTERS, assetId }), [assetId]);
  const { data: page } = usePortfolioTransactions(filters, 1, RECENT_TRANSACTIONS, currencyId);
  const transactions = page?.transactions ?? null;
  const rated = useDayRates((transactions ?? []).map((tx) => ({ currency: tx.currency, date: tx.date.slice(0, 10) })));

  if (error && !data)
    return (
      <div className="Card Empty_State">
        <span className="Empty_State_Title">{t('portfolio.loadFailed')}</span>
        <button type="button" className="Portfolio_Link" onClick={retry}>
          {t('portfolio.retry')}
        </button>
      </div>
    );
  if (!data) return <span className="Earnings_Message">{t('common.loading')}</span>;

  const { asset, totals, market } = data;
  const native = totals.native;
  const meta = [
    asset.ticker,
    asset.isin,
    market ? `${market.symbol} · ${market.source.toUpperCase()}` : null,
    t(`portfolio.allocation_${asset.category}`),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="Earnings Portfolio_Insight">
      <div className="Card Portfolio_Head Portfolio_Asset_Head">
        <div className="Portfolio_Head_Title">
          <span className="Card_Title">{asset.name}</span>
          {asset.goods && (
            <div className="Portfolio_Head_Action">
              <Simple_Button text={t('portfolio.openGoods')} onClick={() => setGoodsOpen(true)} small auto />
            </div>
          )}
        </div>
        <span className="Card_Subtitle">{meta}</span>
        {totals.close !== null && (
          <div className="Portfolio_Asset_Price">
            <span className="Portfolio_Asset_Price_Value Num">{f.money(totals.close)}</span>
            {native?.close !== null && native && native.currency.shortCode !== code && (
              <span className="Portfolio_Muted Num">{f.money(native.close, native.currency)}</span>
            )}
            {totals.changePct !== null && (
              <span className={`Num ${f.tone(totals.changePct)}`}>
                {t('portfolio.changeToday', { value: f.change(totals.changePct) })}
              </span>
            )}
          </div>
        )}
      </div>

      {market ? (
        <div className="Card Portfolio_Asset_Chart_Card">
          <Asset_Chart market={market} markers={data.markers} openPosition={data.openPosition} />
        </div>
      ) : (
        <div className="Card Empty_State">
          <span className="Empty_State_Text">
            {t(asset.goods ? 'portfolio.assetNoChartGoods' : 'portfolio.assetNoChart')}
          </span>
        </div>
      )}

      <div className="Portfolio_Stats">
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.value')}</span>
          <span className="Portfolio_Stat_Value Num">{f.money(totals.value)}</span>
          <span className="Portfolio_Stat_Sub Num">
            {asset.goods
              ? t('goods.valuedLabel')
              : t('portfolio.quantityOf', { quantity: f.quantity(totals.quantity) })}
          </span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.averageCost')}</span>
          <span className="Portfolio_Stat_Value Num">{f.money(totals.averageCost)}</span>
          <span className="Portfolio_Stat_Sub Num">{t('portfolio.costTotal', { value: f.money(totals.cost) })}</span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.unrealized')}</span>
          <span className={`Portfolio_Stat_Value Num ${f.tone(totals.gain)}`}>{f.signedMoney(totals.gain)}</span>
          <span className={`Portfolio_Stat_Sub Num ${f.tone(totals.gainPct)}`}>
            {totals.gainPct === null ? '—' : f.change(totals.gainPct)}
          </span>
        </div>
        <div className="Card Portfolio_Stat">
          <span className="Portfolio_Stat_Label">{t('portfolio.dividendsReceived')}</span>
          <span className={`Portfolio_Stat_Value Num ${f.tone(totals.dividends)}`}>{f.money(totals.dividends)}</span>
          <span className={`Portfolio_Stat_Sub Num ${f.tone(totals.realized)}`}>
            {t('portfolio.realizedOf', { value: f.signedMoney(totals.realized) })}
          </span>
        </div>
      </div>

      {data.positions.length > 0 && (
        <div className="Card Earnings_Card">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('portfolio.byPortfolio')}</span>
            </div>
          </div>
          <div className="Earnings_Body">
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('portfolio.portfolioColumn')}</th>
                    <th className="Right">{t('portfolio.quantity')}</th>
                    <th className="Right">{t('portfolio.averageCost')}</th>
                    <th className="Right">{t('portfolio.value')}</th>
                    <th className="Right">{t('portfolio.unrealized')}</th>
                    <th className="Right">{t('portfolio.realized')}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.positions.map((row) => (
                    <tr
                      key={row.key}
                      className={row.quantity ? 'Clickable' : 'Portfolio_Closed Clickable'}
                      onClick={() => row.portfolio && navigate(`/Portefolio/p/${row.portfolio.id}`)}
                    >
                      <td>
                        <span className="Portfolio_Asset_Cell">
                          <Platform_Badge platform={row.portfolio?.platform ?? null} />
                          <span className="Earnings_Strong">{row.portfolio?.name ?? '—'}</span>
                        </span>
                      </td>
                      <td className="Right Num">{f.quantity(row.quantity)}</td>
                      <td className="Right Num">{f.money(row.averageCost)}</td>
                      <td className="Right Num">{row.quantity ? f.money(row.value) : '—'}</td>
                      <td className={`Right Num ${f.tone(row.quantity ? row.gain : null)}`}>
                        {row.quantity ? f.signedMoney(row.gain) : '—'}
                      </td>
                      <td className={`Right Num ${f.tone(row.realized)}`}>{f.signedMoney(row.realized)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.assetTransactions')}</span>
            <span className="Card_Subtitle">{t('portfolio.assetTransactionsHint', { count: page?.total ?? 0 })}</span>
          </div>
          {(page?.total ?? 0) > RECENT_TRANSACTIONS && (
            <button
              type="button"
              className="Portfolio_Link"
              onClick={() => navigate(`/Portefolio/transacoes?assetId=${assetId}`)}
            >
              {t('portfolio.seeAll')}
            </button>
          )}
        </div>
        <div className="Earnings_Body">
          {!transactions ? (
            <span className="Earnings_Message">{t('common.loading')}</span>
          ) : (
            <div className="Table_Wrap">
              <table className="Table">
                <thead>
                  <tr>
                    <th>{t('portfolio.date')}</th>
                    <th>{t('portfolio.portfolioColumn')}</th>
                    <th>{t('portfolio.kindColumn')}</th>
                    <th className="Right">{t('portfolio.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="Num">
                        {f.day(tx.date)}
                        {timeOf(tx, f.locale) && <div className="Portfolio_Muted">{timeOf(tx, f.locale)}</div>}
                      </td>
                      <td>
                        <span className="Portfolio_Asset_Cell">
                          <Platform_Badge platform={tx.portfolio?.platform ?? null} />
                          {tx.portfolio?.name}
                        </span>
                      </td>
                      <td>{t(`portfolio.kind_${tx.kind}`)}</td>
                      <Transaction_Amount tx={tx} rated={rated} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {goodsOpen && <Goods_Popover assetId={asset.id} onClose={() => setGoodsOpen(false)} />}
    </div>
  );
};

export default Portfolio_Asset;

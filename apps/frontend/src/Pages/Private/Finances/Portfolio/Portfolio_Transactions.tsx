import { useId, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useDayRates } from '../../../../Hooks/Finances/useDayRates';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import {
  EMPTY_TRANSACTION_FILTERS,
  TRANSACTION_KINDS,
  usePortfolioTransactions,
  type Portfolio_Transaction_Filters,
} from '../../../../Hooks/Finances/usePersonalPortfolio';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import { Transaction_Amount, Transaction_Asset } from './Transaction_Amount';
import { Cash_Transaction_Actions, Savings_Badge } from './Savings/Cash_Transaction_Actions';
import { formatDay, localeOf } from '../Earnings/earningsLabels';
import Platform_Badge from './Platform_Badge';
import Goods_Popover from './Goods/Goods_Popover';
import '../Earnings/Earnings.scss';
import './Portfolio.scss';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import { timeOf } from './transactionTime';
import { kindLabelKey } from './transactionKind';

const PAGE_SIZE = 20;
const FILTER_KEYS = Object.keys(EMPTY_TRANSACTION_FILTERS) as (keyof Portfolio_Transaction_Filters)[];

/**
 * Todas as transações da pessoa, de todos os portefólios: os filtros num cartão à
 * parte (datas, origem — manual ou de uma corretora —, plataforma, portefólio,
 * ativo e tipo) e a lista às páginas, na moeda do topo à cotação do dia de cada uma.
 * O servidor dá uma página de cada vez, quantas são e o saldo de todas.
 */
const Portfolio_Transactions = () => {
  const { t, i18n } = useTranslation();
  const groupId = useId();
  const navigate = useNavigate();
  const locale = localeOf(i18n.language);
  const { currencies, selectedCurrency } = useCurrency();
  const { formatIn } = useCurrencyFormat();
  const currencyId = currencies.find((currency) => currency.shortCode === selectedCurrency)?.id ?? '';
  // Os filtros e a página vivem no endereço: o F5, o voltar atrás e um link (o «Ver todas» de um portefólio) mantêm-nos
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.toString();
  const filters = useMemo<Portfolio_Transaction_Filters>(() => {
    const params = new URLSearchParams(query);
    const read = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? '']));
    const source = read.source === 'manual' || read.source === 'api' ? read.source : '';
    return { ...EMPTY_TRANSACTION_FILTERS, ...read, source };
  }, [query]);
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const setPage = (next: number) =>
    setSearchParams(
      (current) => {
        const params = new URLSearchParams(current);
        if (next > 1) params.set('page', String(next));
        else params.delete('page');
        return params;
      },
      { replace: true },
    );
  // A mota aberta (o painel dela)
  const [goodsId, setGoodsId] = useState<string | null>(null);
  const { data, assets, portfolios, error } = usePortfolioTransactions(filters, page, PAGE_SIZE, currencyId);
  const transactions = data?.transactions ?? null;
  // Só as da página se convertem no browser
  const rated = useDayRates(
    (transactions ?? []).map((tx) => ({ currency: tx.currency, date: tx.date.slice(0, 10) })),
  );

  // Um filtro novo volta à primeira página
  const changeFilters = (next: Portfolio_Transaction_Filters) => {
    const params = new URLSearchParams();
    for (const key of FILTER_KEYS) if (next[key]) params.set(key, next[key]);
    setSearchParams(params, { replace: true });
  };
  const setFilter = (key: keyof Portfolio_Transaction_Filters, value: string) =>
    changeFilters({ ...filters, [key]: value });
  const filtered = Object.values(filters).some(Boolean);

  // As plataformas dos portefólios ligados, para o filtro
  const platforms = useMemo(() => {
    const byId = new Map<string, string>();
    for (const portfolio of portfolios) if (portfolio.platform) byId.set(portfolio.platform.id, portfolio.platform.name);
    return [...byId.entries()].map(([value, label]) => ({ value, label }));
  }, [portfolios]);

  // O que entrou menos o que saiu de todas (não só da página), na moeda do topo
  const net = data ? formatIn(data.net, data.currency?.shortCode ?? selectedCurrency) : '';
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="Earnings">
      {error && <span className="Earnings_Message Bad">{error}</span>}

      <div className="Card Earnings_Filter_Card">
        <div className="Earnings_Filters Portfolio_Filters">
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="portfolio-filter-from">{t('portfolio.filterFrom')}</label>
            <Global_Input id="portfolio-filter-from" type="date" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="portfolio-filter-to">{t('portfolio.filterTo')}</label>
            <Global_Input id="portfolio-filter-to" type="date" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
          </div>
          <div className="Earnings_Filter">
            <span className="Eyebrow" id={`${groupId}-filterSource`}>{t('portfolio.filterSource')}</span>
            <div className="Tabs" role="group" aria-labelledby={`${groupId}-filterSource`}>
              {(['', 'manual', 'api'] as const).map((source) => (
                <button
                  key={source || 'all'}
                  type="button"
                  className={filters.source === source ? 'Active' : ''} aria-pressed={filters.source === source}
                  onClick={() => setFilter('source', source)}
                >
                  {source ? t(`portfolio.source_${source}`) : t('portfolio.all')}
                </button>
              ))}
            </div>
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="portfolio-filter-platform">{t('portfolio.filterPlatform')}</label>
            <Global_Dropdown
              id="portfolio-filter-platform"
              value={filters.platformId}
              onChange={(value) => setFilter('platformId', String(value))}
              options={[{ value: '', label: t('portfolio.all') }, ...platforms]}
            />
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="portfolio-filter-portfolio">{t('portfolio.filterPortfolio')}</label>
            <Global_Dropdown
              id="portfolio-filter-portfolio"
              value={filters.portfolioId}
              onChange={(value) => setFilter('portfolioId', String(value))}
              options={[
                { value: '', label: t('portfolio.all') },
                ...portfolios.map((portfolio) => ({ value: portfolio.id, label: portfolio.name })),
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="portfolio-filter-asset">{t('portfolio.filterAsset')}</label>
            <Global_Dropdown
              id="portfolio-filter-asset"
              value={filters.assetId}
              onChange={(value) => setFilter('assetId', String(value))}
              options={[
                { value: '', label: t('portfolio.all') },
                ...assets.map((asset) => ({ value: asset.id, label: asset.ticker ? `${asset.ticker} · ${asset.name}` : asset.name })),
              ]}
            />
          </div>
          <div className="Earnings_Filter">
            <label className="Eyebrow" htmlFor="portfolio-filter-kind">{t('portfolio.filterKind')}</label>
            <Global_Dropdown
              id="portfolio-filter-kind"
              value={filters.kind}
              onChange={(value) => setFilter('kind', String(value))}
              options={[
                { value: '', label: t('portfolio.all') },
                ...TRANSACTION_KINDS.map((kind) => ({ value: kind, label: t(`portfolio.kind_${kind}`) })),
              ]}
            />
          </div>
          {filtered && (
            <button type="button" className="Earnings_Clear" onClick={() => changeFilters(EMPTY_TRANSACTION_FILTERS)}>
              {t('purchasesDashboard.clear')}
            </button>
          )}
        </div>
      </div>

      <div className="Card Earnings_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('portfolio.transactionsTitle')}</span>
            <span className="Card_Subtitle">
              {total > 0
                ? t('portfolio.transactionsSummary', { count: total, net }) +
                  (data?.estimatedRates ? t('finances.ratesEstimated', { count: data.estimatedRates }) : '')
                : t('portfolio.transactionsSubtitle')}
            </span>
          </div>
        </div>
        <div className="Earnings_Body">
          {!transactions ? (
            <span className="Earnings_Message">{t('common.loading')}</span>
          ) : total === 0 ? (
            <div className="Empty_State">
              <span className="Empty_State_Title">{t(filtered ? 'portfolio.transactionsNoMatch' : 'portfolio.transactionsEmpty')}</span>
              {!filtered && <span className="Empty_State_Text">{t('portfolio.emptyText')}</span>}
            </div>
          ) : (
            <>
              <div className="Table_Wrap">
                <table className="Table">
                  <thead>
                    <tr>
                      <th>{t('portfolio.date')}</th>
                      <th>{t('portfolio.portfolioColumn')}</th>
                      <th>{t('portfolio.assetColumn')}</th>
                      <th>{t('portfolio.kindColumn')}</th>
                      <th>{t('portfolio.notes')}</th>
                      <th className="Right">{t('portfolio.amount')}</th>
                      <th aria-label={t('savings.actions')} />
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((tx) => (
                      <tr
                        key={tx.id}
                        className={tx.asset.subClass === 'vehicle' ? 'Clickable' : undefined}
                        onClick={tx.asset.subClass === 'vehicle' ? () => setGoodsId(tx.asset.id) : undefined} tabIndex={tx.asset.subClass === 'vehicle' ? 0 : undefined} onKeyDown={activateOnKey}
                      >
                        <td className="Num">
                          {formatDay(tx.date.slice(0, 10), locale)}
                          {timeOf(tx, locale) && <div className="Portfolio_Muted">{timeOf(tx, locale)}</div>}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="Portfolio_Link"
                            onClick={(event) => {
                              event.stopPropagation();
                              navigate(`/Portefolio/p/${tx.portfolioId}`);
                            }}
                          >
                            <Platform_Badge platform={tx.portfolio?.platform ?? null} />
                            {tx.portfolio?.name}
                          </button>
                        </td>
                        <Transaction_Asset tx={tx} />
                        <td>
                          {t(kindLabelKey(tx))}
                          <Savings_Badge tx={tx} />
                        </td>
                        <td className="Portfolio_Muted">
                          {tx.notes ??
                            (tx.externalType && tx.externalType !== 'in_kind' && !tx.savingsPeriod && !tx.externalType.startsWith('savings_')
                              ? t('portfolio.fromBroker')
                              : '—')}
                        </td>
                        <Transaction_Amount tx={tx} rated={rated} />
                        <Cash_Transaction_Actions tx={tx} />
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
                pageSize={PAGE_SIZE}
              />
            </>
          )}
        </div>
      </div>
      {goodsId && <Goods_Popover assetId={goodsId} onClose={() => setGoodsId(null)} />}
    </div>
  );
};

export default Portfolio_Transactions;

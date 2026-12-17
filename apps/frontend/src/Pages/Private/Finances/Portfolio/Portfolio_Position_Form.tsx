import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import {
  CRYPTO_SOURCES,
  findMarketPrice,
  searchMarkets,
  usePortfolioPositions,
  type Crypto_Source,
  type Market_Result,
  type Personal_Portfolio,
  type Position_Transaction_Body,
} from '../../../../Hooks/Finances/usePersonalPortfolio';
import { amountInput, localToday, parseAmount } from '../../../../Hooks/Finances/portfolioInput';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import { instantOf } from './transactionTime';

interface Portfolio_Position_Form_Props {
  // securities: ações e ETF do Yahoo · crypto: um par da Binance ou da Coinbase
  assetType: 'securities' | 'crypto';
  portfolio: Personal_Portfolio;
  // Os outros portefólios manuais (de onde pode sair o dinheiro)
  portfolios: Personal_Portfolio[];
  header: React.ReactNode;
  errorLine: React.ReactNode;
  saving: boolean;
  onBack: () => void;
  onSubmit: (body: Position_Transaction_Body) => void;
  // Diz ao popover se já se mexeu no formulário (para perguntar antes de o fechar)
  onDirtyChange?: (dirty: boolean) => void;
}

// As stablecoins do dólar pagam-se em dólares; os pence ingleses em libras
const STABLE_USD = ['USDT', 'USDC', 'FDUSD', 'BUSD', 'DAI', 'TUSD', 'USDP'];
const currencyOfQuote = (quote: string | null) =>
  !quote ? null : quote === 'GBX' ? 'GBP' : STABLE_USD.includes(quote) ? 'USD' : quote;
// O próprio portefólio, ou dinheiro novo (que entra ou sai da carteira)
const SELF = 'self';
const NEW = 'new';
// Na cripto: a stablecoin do par num portefólio (`asset:<id>`, `asset:self`) ou sem dinheiro
const ASSET = 'asset:';
const EXTERNAL = 'external';

/**
 * Uma compra ou venda à mão: o mercado (pesquisa no Yahoo, ou um par da corretora de
 * cripto escolhida), o tipo, a data, a quantidade, o preço (o fecho desse dia proposto,
 * enquanto não se escreve outro), a comissão, a moeda e de onde vem o dinheiro.
 */
const Portfolio_Position_Form = ({
  assetType,
  portfolio,
  portfolios,
  header,
  errorLine,
  saving,
  onBack,
  onSubmit,
  onDirtyChange,
}: Portfolio_Position_Form_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const groupId = useId();
  const { currencies } = useCurrency();
  const { formatIn } = useCurrencyFormat();
  const crypto = assetType === 'crypto';

  const [source, setSource] = useState<Crypto_Source>('binance');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Market_Result[] | null>(null);
  const [searching, setSearching] = useState(false);
  // A pesquisa falhou (não é o mesmo que «nenhum mercado»): `searchAttempt` volta a tentar
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [market, setMarket] = useState<Market_Result | null>(null);

  const [kind, setKind] = useState<'buy' | 'sell'>('buy');
  const [date, setDate] = useState(localToday);
  const [time, setTime] = useState('');
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  // O preço proposto (o fecho do dia, na moeda dele); escrever um à mão para de o propor.
  // `available`: a moeda do mercado está na lista (sem ela não se propõe: o preço iria noutra moeda)
  const [suggested, setSuggested] = useState<{ price: number; date: string; code: string | null; available: boolean } | null>(null);
  const priceTyped = useRef(false);
  const [fee, setFee] = useState('');
  const [currencyId, setCurrencyId] = useState('');
  const [cashFrom, setCashFrom] = useState(NEW);
  const [notes, setNotes] = useState('');
  // O que o portefólio tem de cada mercado (o «Tens X» de uma venda)
  const { positions } = usePortfolioPositions(portfolio.id);

  // Um preço só se propõe com o mercado escolhido, que já conta
  const dirty = Boolean(market || query.trim() || quantity.trim() || price.trim() || fee.trim() || notes.trim() || time);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // A pesquisa, um pouco depois de se parar de escrever
  useEffect(() => {
    const text = query.trim();
    if (market || text.length < (crypto ? 2 : 1)) {
      setResults(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      setSearchFailed(false);
      searchMarkets(crypto ? 'crypto' : 'stock', text, crypto ? source : undefined)
        .then((rows) => !cancelled && setResults(rows))
        .catch(() => {
          if (cancelled) return;
          setResults(null);
          setSearchFailed(true);
        })
        .finally(() => !cancelled && setSearching(false));
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, crypto, source, market, searchAttempt]);

  // O fecho do dia escolhido, para propor o preço e a moeda
  useEffect(() => {
    if (!market || !date) return;
    let cancelled = false;
    findMarketPrice(market, date)
      .then((found) => {
        if (cancelled) return;
        // Sem fecho nesse dia: o que se propôs para o dia anterior já não vale
        if (!found) {
          setSuggested(null);
          if (!priceTyped.current) setPrice('');
          return;
        }
        const code = currencyOfQuote(found.quote ?? market.quote);
        // Os pence ingleses passam a libras
        const value = found.quote === 'GBX' ? found.close / 100 : found.close;
        const currency = currencies.find((item) => item.shortCode === code);
        setSuggested({ price: value, date: found.date, code, available: Boolean(currency) });
        if (!currency) {
          // Numa moeda que não há (CHF, SEK…) não se põe o preço: ficava gravado noutra moeda
          if (!priceTyped.current) setPrice('');
          return;
        }
        // Com a vírgula decimal: o "65.125" de um preço lia-se como milhares
        if (!priceTyped.current) setPrice(amountInput(value));
        setCurrencyId((current) => current || currency.id);
      })
      .catch(() => {
        if (cancelled) return;
        setSuggested(null);
        if (!priceTyped.current) setPrice('');
      });
    return () => {
      cancelled = true;
    };
  }, [market, date, currencies]);

  const chooseMarket = (chosen: Market_Result) => {
    setMarket(chosen);
    setResults(null);
    setCurrencyId('');
    priceTyped.current = false;
    setSuggested(null);
  };
  const changeMarket = () => {
    setMarket(null);
    setPrice('');
    setSuggested(null);
  };

  // A quantidade que o portefólio tem deste mercado (pelo símbolo)
  const marketSymbol = market ? (market.yahooSymbol ?? market.symbol) : null;
  const held =
    market && positions
      ? positions
          .filter((position) => position.symbol === marketSymbol)
          .reduce((total, position) => total + position.quantity, 0)
      : null;

  // Mudar a moeda não muda o preço: o proposto está na moeda do mercado, por isso sai (e volta se se voltar a ela)
  const changeCurrency = (nextId: string) => {
    setCurrencyId(nextId);
    if (priceTyped.current || !suggested?.available) return;
    const nextCode = currencies.find((item) => item.id === nextId)?.shortCode;
    setPrice(nextCode === suggested.code ? amountInput(suggested.price) : '');
  };

  const others = portfolios.filter((item) => item.id !== portfolio.id);
  // Um par cotado numa stablecoin do dólar (BTC/USDC) paga-se também com ela
  const stable = crypto && market?.quote && STABLE_USD.includes(market.quote) ? market.quote : null;
  const cashOptions = [
    { value: NEW, label: t(kind === 'buy' ? 'portfolio.cashNewBuy' : 'portfolio.cashNewSell') },
    { value: SELF, label: t('portfolio.cashSelf', { name: portfolio.name }) },
    ...others.map((item) => ({ value: item.id, label: item.name })),
    ...(stable
      ? [
          { value: `${ASSET}${SELF}`, label: t('portfolio.cashAsset', { coin: stable, name: portfolio.name }) },
          ...others.map((item) => ({ value: `${ASSET}${item.id}`, label: t('portfolio.cashAsset', { coin: stable, name: item.name }) })),
        ]
      : []),
    ...(crypto ? [{ value: EXTERNAL, label: t(kind === 'buy' ? 'portfolio.cashExternalBuy' : 'portfolio.cashExternalSell') }] : []),
  ];
  // Ao mudar de par, uma escolha que deixou de existir volta ao dinheiro novo
  const cashFromValid = cashOptions.some((option) => option.value === cashFrom);
  const cashMode = !cashFromValid || cashFrom === NEW ? 'new' : cashFrom === EXTERNAL ? 'external' : cashFrom.startsWith(ASSET) ? 'asset' : 'portfolio';
  const cashTarget = cashMode === 'asset' ? cashFrom.slice(ASSET.length) : cashFrom;
  // Paga-se em stablecoin: conta em dólares
  const usd = currencies.find((item) => item.shortCode === 'USD');
  const usedCurrencyId = cashMode === 'asset' && usd ? usd.id : currencyId;

  // Escritos à portuguesa ou à inglesa; na quantidade o ponto é sempre decimal ("1.500" BTC = 1,5)
  const qty = parseAmount(quantity, { groupDot: false }) ?? 0;
  const unit = parseAmount(price) ?? 0;
  const fees = fee.trim() ? parseAmount(fee) : 0;
  const total = qty > 0 && unit > 0 && fees !== null ? (kind === 'buy' ? qty * unit + fees : qty * unit - fees) : 0;
  const code = currencies.find((item) => item.id === usedCurrencyId)?.shortCode;
  const valid =
    Boolean(market) && qty > 0 && unit > 0 && fees !== null && fees >= 0 && total > 0 && Boolean(usedCurrencyId) && Boolean(date);


  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || !market || fees === null || saving) return;
    onSubmit({
      kind,
      date,
      at: instantOf(date, time),
      ...(market.yahooSymbol ? { yahooSymbol: market.yahooSymbol } : { instrumentId: market.instrumentId! }),
      quantity: qty,
      price: unit,
      fee: fees,
      currencyId: usedCurrencyId,
      cash: cashMode,
      ...((cashMode === 'portfolio' || cashMode === 'asset') && cashTarget !== SELF ? { cashPortfolioId: cashTarget } : {}),
      notes: notes.trim() || null,
    });
  };

  return (
    <form className="Popover_Card Narrow" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
      {header}
      <div className="Popover_Body Single_Column">
        {crypto && (
          <div className="Form_Field">
            <label id={`${groupId}-exchange`}>{t('portfolio.exchange')}</label>
            <div className="Tabs" role="group" aria-labelledby={`${groupId}-exchange`}>
              {CRYPTO_SOURCES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={source === option ? 'Active' : ''} aria-pressed={source === option}
                  onClick={() => {
                    setSource(option);
                    changeMarket();
                  }}
                >
                  {t(`portfolio.exchange_${option}`)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="Form_Field">
          <label htmlFor="portfolio-market">{t(crypto ? 'portfolio.marketCrypto' : 'portfolio.marketStock')} *</label>
          {market ? (
            <div className="Portfolio_Market_Chosen">
              <span className="Portfolio_Choice_Name">
                {market.name}
                <span className="Portfolio_Muted Num"> · {market.symbol}</span>
              </span>
              <span className="Portfolio_Choice_Meta">{market.venue}</span>
              <button type="button" className="Portfolio_Link" onClick={changeMarket}>
                {t('portfolio.marketChange')}
              </button>
            </div>
          ) : (
            <>
              <Global_Input
                id="portfolio-market"
                value={query}
                placeholder={t(crypto ? 'portfolio.marketCryptoPlaceholder' : 'portfolio.marketStockPlaceholder')}
                onChange={(e) => setQuery(e.target.value)}
              />
              {searching && <span className="Field_Hint">{t('portfolio.marketSearching')}</span>}
              {searchFailed && !searching && query.trim().length >= (crypto ? 2 : 1) && (
                <span className="Field_Hint Portfolio_Error">
                  {t('portfolio.loadFailed')}{' '}
                  <button type="button" className="Portfolio_Link" onClick={() => setSearchAttempt((value) => value + 1)}>
                    {t('portfolio.retry')}
                  </button>
                </span>
              )}
              {results && !searching && results.length === 0 && (
                <span className="Field_Hint">{t('portfolio.marketNone')}</span>
              )}
              {results && results.length > 0 && (
                <div className="Portfolio_Market_Results">
                  {results.slice(0, 8).map((row) => (
                    <button
                      key={row.instrumentId ?? row.yahooSymbol}
                      type="button"
                      className="Portfolio_Choice Portfolio_Market_Result"
                      onClick={() => chooseMarket(row)}
                    >
                      <span className="Portfolio_Choice_Name">
                        {row.name}
                        <span className="Portfolio_Muted Num"> · {row.symbol}</span>
                      </span>
                      <span className="Portfolio_Choice_Meta">
                        {[row.venue, row.etf ? 'ETF' : null].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="Form_Field">
          <div className="Tabs">
            {(['buy', 'sell'] as const).map((option) => (
              <button
                key={option}
                type="button"
                className={kind === option ? 'Active' : ''} aria-pressed={kind === option}
                onClick={() => setKind(option)}
              >
                {t(`portfolio.kind_${option}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="Portfolio_Pair">
          <div className="Form_Field">
            <label htmlFor="portfolio-position-date">{t('portfolio.dateTime')} *</label>
            <div className="Portfolio_When">
              <Global_Input id="portfolio-position-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <label htmlFor="portfolio-position-time" className="Portfolio_Hidden_Label">{t('portfolio.time')}</label>
              <Global_Input id="portfolio-position-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </div>
          </div>
          <div className="Form_Field">
            <label htmlFor="portfolio-quantity">{t('portfolio.quantity')} *</label>
            <Global_Input id="portfolio-quantity" inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            {kind === 'sell' && held !== null && (
              <span className="Field_Hint Num">
                {t('portfolio.holding', { quantity: held.toLocaleString(locale, { maximumFractionDigits: 8 }) })}
                {held > 0 && (
                  <>
                    {' '}
                    <button type="button" className="Portfolio_Link" onClick={() => setQuantity(amountInput(held))}>
                      {t('portfolio.sellAll')}
                    </button>
                  </>
                )}
              </span>
            )}
          </div>
        </div>

        <div className="Portfolio_Pair">
          <div className="Form_Field">
            <label htmlFor="portfolio-price">{t('portfolio.unitPrice')} *</label>
            <Global_Input
              id="portfolio-price"
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                priceTyped.current = true;
                setPrice(e.target.value);
              }}
            />
            {suggested && suggested.available && (
              <span className="Field_Hint">
                {t('portfolio.priceSuggested', {
                  price: formatIn(suggested.price, suggested.code),
                  date: formatDateOnly(suggested.date, locale),
                })}
              </span>
            )}
            {suggested && suggested.available && code && suggested.code !== code && (
              <span className="Field_Hint Portfolio_Error">
                {t('portfolio.priceCurrencyMismatch', { quote: suggested.code ?? '—', currency: code })}
              </span>
            )}
            {suggested && !suggested.available && (
              <span className="Field_Hint Portfolio_Error">
                {t('portfolio.priceCurrencyUnavailable', {
                  price: formatIn(suggested.price, suggested.code),
                  date: formatDateOnly(suggested.date, locale),
                  currency: suggested.code ?? '—',
                })}
              </span>
            )}
          </div>
          <div className="Form_Field">
            <label htmlFor="portfolio-position-currency">{t('portfolio.currency')} *</label>
            <Global_Dropdown
              id="portfolio-position-currency"
              disabled={cashMode === 'asset'}
              value={usedCurrencyId}
              onChange={(next) => changeCurrency(String(next))}
              options={currencies.map((currency) => ({ value: currency.id, label: `${currency.shortCode} · ${currency.name}` }))}
            />
          </div>
        </div>

        <div className="Form_Field">
          <label htmlFor="portfolio-fee">{t('portfolio.fee')}</label>
          <Global_Input id="portfolio-fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
        </div>

        <div className="Form_Field">
          <label htmlFor="portfolio-cash-from">{t(kind === 'buy' ? 'portfolio.cashFromBuy' : 'portfolio.cashFromSell')}</label>
          <Global_Dropdown
            id="portfolio-cash-from"
            value={cashFromValid ? cashFrom : NEW}
            onChange={(next) => setCashFrom(String(next))}
            options={cashOptions}
          />
          <span className="Field_Hint">
            {cashMode === 'asset'
              ? t(kind === 'buy' ? 'portfolio.cashAssetBuyHint' : 'portfolio.cashAssetSellHint', { coin: stable })
              : cashMode === 'external'
                ? t(kind === 'buy' ? 'portfolio.cashExternalBuyHint' : 'portfolio.cashExternalSellHint')
                : t(cashMode === 'new' ? (kind === 'buy' ? 'portfolio.cashNewBuyHint' : 'portfolio.cashNewSellHint') : 'portfolio.cashPortfolioHint')}
          </span>
        </div>

        <div className="Form_Field">
          <label htmlFor="portfolio-position-notes">{t('portfolio.notes')}</label>
          <Global_Input id="portfolio-position-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {total > 0 && code && (
          <span className="Field_Hint Num">
            {t(kind === 'buy' ? 'portfolio.totalBuy' : 'portfolio.totalSell', { total: formatIn(total, code) })}
          </span>
        )}
        {errorLine}
      </div>
      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('portfolio.back')} onClick={onBack} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('common.save')} disabled={saving || !valid} />
        </div>
      </div>
    </form>
  );
};

export default Portfolio_Position_Form;

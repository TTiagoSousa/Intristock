import { createHmac } from 'node:crypto';

// A API privada da Bybit (v5). Cada pedido é assinado com o segredo: HMAC-SHA256 de
// tempo + chave + janela + parâmetros, em hex
// Cada chave só vale no servidor do site em que foi criada (o global, o europeu…): ao
// ligar procura-se o que a aceita, e fica guardado
export const BYBIT_HOSTS = [
  'api.bybit.com',
  'api.bybit.eu',
  'api.bybit.tr',
  'api.bybit.kz',
  'api.bybitgeorgia.ge',
  'api.bybit.ae',
  'api.bybit.id',
];
const RECV_WINDOW = '10000';
const TIMEOUT_MS = 30_000;
// Bem abaixo dos limites por conta (as rotas mais apertadas aguentam 5 pedidos por segundo)
const GAP_MS = 220;
// Demasiados pedidos: espera e tenta outra vez, no máximo estas vezes
const RATE_RETRIES = 5;
const RATE_WAIT_MS = 5_000;

export type BybitCredentials = { apiKey: string; apiSecret: string; host?: string };

/** Um erro que a pessoa percebe (a chave recusada, sem permissão…), com o código da Bybit. */
export class BybitError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

const MESSAGES: Record<number, string> = {
  10002: 'O relógio do servidor está desacertado para a Bybit',
  10003: 'A Bybit não reconhece esta chave',
  10004: 'O segredo não bate com a chave',
  10005: 'A chave não tem permissão para ler isto',
  10010: 'A chave só aceita pedidos de outros IPs',
  33004: 'A chave expirou',
  180004: 'Esta parte da API só existe no site global da Bybit',
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface BybitBody<T> {
  retCode: number;
  retMsg: string;
  result: T;
}

let lastRequestAt = 0;

/** Um GET assinado; devolve o `result` ou atira um `BybitError`. */
export async function bybitGet<T>(
  credentials: BybitCredentials,
  path: string,
  params: Record<string, string | number | undefined>,
): Promise<T> {
  const query = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');
  const host = credentials.host ?? BYBIT_HOSTS[0];

  for (let attempt = 0; ; attempt += 1) {
    const wait = lastRequestAt + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();

    const timestamp = String(Date.now());
    const sign = createHmac('sha256', credentials.apiSecret)
      .update(timestamp + credentials.apiKey + RECV_WINDOW + query)
      .digest('hex');
    let response: Response;
    try {
      response = await fetch(`https://${host}${path}${query ? `?${query}` : ''}`, {
        headers: {
          'X-BAPI-API-KEY': credentials.apiKey,
          'X-BAPI-TIMESTAMP': timestamp,
          'X-BAPI-RECV-WINDOW': RECV_WINDOW,
          'X-BAPI-SIGN': sign,
          'User-Agent': 'IntriStock',
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new BybitError('Sem resposta da Bybit');
    }

    // 403: o limite do IP (ou um país bloqueado); 429 por precaução
    const limited = response.status === 403 || response.status === 429;
    const body = limited ? null : ((await response.json().catch(() => null)) as BybitBody<T> | null);
    if (limited || body?.retCode === 10006 || body?.retCode === 10018) {
      if (attempt >= RATE_RETRIES)
        throw new BybitError('A Bybit está a limitar os pedidos (ou não aceita este país). Tenta mais tarde');
      await sleep(RATE_WAIT_MS * (attempt + 1));
      continue;
    }
    if (!body) throw new BybitError(`A Bybit respondeu HTTP ${response.status}`);
    if (body.retCode !== 0) {
      throw new BybitError(
        MESSAGES[body.retCode] ?? `A Bybit recusou o pedido (${body.retCode}: ${body.retMsg})`,
        body.retCode,
      );
    }
    return body.result;
  }
}

/** Uma lista às páginas (`cursor` → `nextPageCursor`), todas juntas. */
export async function bybitPages<T>(
  credentials: BybitCredentials,
  path: string,
  params: Record<string, string | number | undefined>,
  pick: (result: Record<string, unknown>) => T[],
): Promise<T[]> {
  const items: T[] = [];
  let cursor = '';
  for (let page = 0; page < 1000; page += 1) {
    const result = await bybitGet<Record<string, unknown>>(credentials, path, { ...params, cursor: cursor || undefined });
    items.push(...pick(result));
    cursor = typeof result.nextPageCursor === 'string' ? result.nextPageCursor : '';
    if (!cursor) break;
  }
  return items;
}

// --- a chave e a conta --------------------------------------------------------

export interface BybitKeyInfo {
  /** 1 = só de leitura */
  readOnly: number;
  userID: number;
  /** 1 = conta unificada (UTA); 0 = clássica */
  uta?: number;
  /** Em quantos dias expira (só nas chaves sem IP) */
  deadlineDay?: number;
}

export const fetchBybitKeyInfo = (credentials: BybitCredentials) =>
  bybitGet<BybitKeyInfo>(credentials, '/v5/user/query-api', {});

/**
 * A chave no servidor certo: tenta cada um (o global primeiro) até um a reconhecer.
 * Só passa ao seguinte quando a chave não existe nesse (10003); outro erro pára logo.
 */
export async function findBybitKeyHost(apiKey: string, apiSecret: string) {
  let last: unknown = null;
  for (const host of BYBIT_HOSTS) {
    try {
      return { host, info: await fetchBybitKeyInfo({ apiKey, apiSecret, host }) };
    } catch (error) {
      last = error;
      if (!(error instanceof BybitError) || error.code !== 10003) throw error;
    }
  }
  throw last;
}

// --- os históricos (cada um numa janela máxima) --------------------------------

export interface BybitDeposit {
  id?: string;
  coin: string;
  amount: string;
  txID: string;
  txIndex?: string;
  status: number;
  successAt: string;
}

export interface BybitInternalDeposit {
  id: string;
  coin: string;
  amount: string;
  status: number;
  createdTime: string;
}

export interface BybitWithdrawal {
  withdrawId: string;
  coin: string;
  amount: string;
  withdrawFee: string;
  status: string;
  createTime: string;
  updateTime: string;
}

export interface BybitExecution {
  symbol: string;
  side: 'Buy' | 'Sell';
  execId: string;
  execPrice: string;
  execQty: string;
  execValue: string;
  execFee: string;
  feeCurrency?: string;
  execType?: string;
  execTime: string;
}

/** Uma linha do livro da conta unificada: cada mudança do saldo de uma moeda. */
export interface BybitLedgerRow {
  id: string;
  category?: string;
  symbol?: string;
  type: string;
  currency: string;
  /** A mudança do saldo, já com a comissão e o funding */
  change: string;
  tradePrice?: string;
  tradeId?: string;
  transactionTime: string;
}

/**
 * Uma linha do histórico da conta de financiamento: `ioDirection` I (entrou) ou O (saiu),
 * `createTime` em segundos. Não tem id: o `currcCursor` é o da linha.
 */
export interface BybitFundingRecord {
  currency: string;
  ioDirection: string;
  txnAmt: string;
  createTime: string;
  showBusiType: string;
  description?: string;
  currcCursor?: string;
}

export interface BybitConvert {
  accountType: string;
  exchangeTxId: string;
  fromCoin: string;
  fromAmount: string;
  toCoin: string;
  toAmount: string;
  exchangeStatus: string;
  createdAt: string;
}

type Window = { startTime: number; endTime: number };

export const fetchBybitDeposits = (credentials: BybitCredentials, window: Window) =>
  bybitPages<BybitDeposit>(credentials, '/v5/asset/deposit/query-record', { ...window, limit: 50 }, (result) => (result.rows as BybitDeposit[]) ?? []);

export const fetchBybitInternalDeposits = (credentials: BybitCredentials, window: Window) =>
  bybitPages<BybitInternalDeposit>(
    credentials,
    '/v5/asset/deposit/query-internal-record',
    { ...window, limit: 50 },
    (result) => (result.rows as BybitInternalDeposit[]) ?? [],
  );

export const fetchBybitWithdrawals = (credentials: BybitCredentials, window: Window) =>
  bybitPages<BybitWithdrawal>(
    credentials,
    '/v5/asset/withdraw/query-record',
    // 2 = as que saíram pela rede e as internas (para outra conta da Bybit); sem ele só as da rede
    { ...window, withdrawType: 2, limit: 50 },
    (result) => (result.rows as BybitWithdrawal[]) ?? [],
  );

export const fetchBybitExecutions = (credentials: BybitCredentials, window: Window) =>
  bybitPages<BybitExecution>(
    credentials,
    '/v5/execution/list',
    { category: 'spot', ...window, limit: 100 },
    (result) => (result.list as BybitExecution[]) ?? [],
  );

/** O livro da conta unificada (janelas até 7 dias, 2 anos para trás). */
export const fetchBybitLedger = (credentials: BybitCredentials, window: Window) =>
  bybitPages<BybitLedgerRow>(
    credentials,
    '/v5/account/transaction-log',
    { accountType: 'UNIFIED', ...window, limit: 50 },
    (result) => (result.list as BybitLedgerRow[]) ?? [],
  );

/**
 * O histórico da conta de financiamento: é onde está a cripto comprada com cartão ou com
 * euros («Buy Crypto»), que não aparece nos depósitos nem no livro da conta unificada.
 */
export const fetchBybitFundingHistory = (credentials: BybitCredentials, window: Window) =>
  bybitPages<BybitFundingRecord>(
    credentials,
    '/v5/asset/fundinghistory',
    { ...window, limit: 50 },
    (result) => (result.list as BybitFundingRecord[]) ?? [],
  );

/**
 * As conversões (Convert) de todas as contas, às páginas pelo número (sem filtro de tempo):
 * as feitas na app só estão aqui desde 10 set 2025. Sem permissão para as ler, vazia.
 */
export async function fetchBybitConverts(credentials: BybitCredentials): Promise<BybitConvert[]> {
  const items: BybitConvert[] = [];
  const LIMIT = 100;
  for (let index = 1; index <= 200; index += 1) {
    let result: { list?: BybitConvert[] };
    try {
      result = await bybitGet(credentials, '/v5/asset/exchange/query-convert-history', { index, limit: LIMIT });
    } catch (error) {
      if (error instanceof BybitError && (error.code === 10005 || error.code === 180004)) return items;
      throw error;
    }
    const page = result.list ?? [];
    items.push(...page);
    if (page.length < LIMIT) break;
  }
  return items;
}

// --- os saldos de agora --------------------------------------------------------

/**
 * Quanto há de cada moeda agora, em todas as contas que a API mostra: a de negociação (a
 * unificada, menos o que está emprestado; ou, numa conta clássica, o spot), a de
 * financiamento, o Earn e, no site global, os robôs, o copy trading e a Launchpool. Uma
 * conta que a chave não pode ler fica de fora; nulo se nem a de negociação se leu.
 */
export async function fetchBybitBalances(credentials: BybitCredentials, uta: boolean): Promise<Map<string, number> | null> {
  const balances = new Map<string, number>();
  const add = (coin: string | undefined, value: string | number | undefined, sign = 1) => {
    const amount = Number(value ?? 0);
    if (coin && Number.isFinite(amount) && amount) balances.set(coin, (balances.get(coin) ?? 0) + sign * amount);
  };

  let trading = false;
  if (uta) {
    try {
      const result = await bybitGet<{ list?: { coin?: { coin: string; walletBalance: string; spotBorrow?: string }[] }[] }>(
        credentials,
        '/v5/account/wallet-balance',
        { accountType: 'UNIFIED' },
      );
      for (const account of result.list ?? [])
        for (const item of account.coin ?? []) {
          add(item.coin, item.walletBalance);
          // O emprestado está no saldo mas não é da pessoa
          add(item.coin, item.spotBorrow, -1);
        }
      trading = true;
    } catch {
      // Sem permissão: fica sem saldo para acertar
    }
  }
  for (const accountType of uta ? ['FUND'] : ['SPOT', 'FUND']) {
    try {
      const result = await bybitGet<{ balance?: { coin: string; walletBalance: string }[] }>(
        credentials,
        '/v5/asset/transfer/query-account-coins-balance',
        { accountType },
      );
      for (const item of result.balance ?? []) add(item.coin, item.walletBalance);
      if (accountType === 'SPOT') trading = true;
    } catch {
      // Sem permissão ou sem essa conta: fica de fora
    }
  }
  if (!trading) return null;

  // O que está no Earn continua a ser da pessoa (só não está na carteira)
  for (const category of ['FlexibleSaving', 'OnChain']) {
    try {
      const result = await bybitGet<{ list?: { coin: string; amount: string }[] }>(credentials, '/v5/earn/position', { category });
      for (const item of result.list ?? []) add(item.coin, item.amount);
    } catch {
      // A chave sem a leitura do Earn: o que lá estiver não conta
    }
  }

  // As outras contas (robôs, copy trading, Launchpool…), só no site global
  try {
    const result = await bybitGet<{ list?: { accountType: string; coinDetail?: { coin: string; equity: string }[] }[] }>(
      credentials,
      '/v5/asset/asset-overview',
      {},
    );
    const READ = ['FundingAccount', 'UnifiedTradingAccount', 'Earn', 'Spot', 'Contract'];
    for (const account of result.list ?? [])
      if (!READ.includes(account.accountType)) for (const item of account.coinDetail ?? []) add(item.coin, item.equity);
  } catch {
    // Num site regional não existe
  }
  return balances;
}

// --- os pares do spot (pública) -------------------------------------------------

/** Cada par do spot da Bybit: a moeda base e a cotada (BTCUSDT → BTC, USDT). */
export async function fetchBybitSpotPairs(host = BYBIT_HOSTS[0]): Promise<Map<string, { base: string; quote: string }>> {
  const response = await fetch(`https://${host}/v5/market/instruments-info?category=spot&limit=1000`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'User-Agent': 'IntriStock' },
  });
  const body = (await response.json()) as BybitBody<{ list?: { symbol: string; baseCoin: string; quoteCoin: string }[] }>;
  if (body.retCode !== 0) throw new BybitError('A Bybit não deu a lista dos pares');
  return new Map((body.result.list ?? []).map((item) => [item.symbol, { base: item.baseCoin, quote: item.quoteCoin }]));
}

import { randomUUID } from 'crypto';
import { isoDay } from 'src/utils/dates';
import { assertNotFuture, transactionInstant } from './transactionInstant';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StockPriceService } from 'src/market-data/stock-price.service';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { PortfolioTransactionData } from '../repositories/personal-portfolio-repository';
import { CreatePositionTransactionDto } from '../dto/personal-portfolio.dto';
import { compareLedger, IN_KIND, POSITION_SIGN } from './portfolioLedger';
import { serializeByKey } from './serializeByKey';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { checkSavingsMove } from './savings/checkSavingsMove';
import { recordSavingsPenalty } from './savings/recordSavingsPenalty';

// Os mercados de cripto que se escolhem à mão
const CRYPTO_SOURCES = ['binance', 'coinbase', 'bybit'];
// As casas do valor e do preço (as colunas são `Decimal` do Prisma, 65 dígitos com 30 casas)
const AMOUNT_DIGITS = 8;
const PRICE_DIGITS = 10;
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;
// As stablecoins do dólar: um par cotado nelas paga-se (ou recebe-se) nelas, a 1 dólar
const STABLE_USD = ['USDT', 'USDC', 'FDUSD', 'BUSD', 'DAI', 'TUSD', 'USDP'];

/**
 * O mercado da stablecoin com que se paga (ou que se recebe): o que o portefólio já tem dela
 * (para a venda ver o que lá está) ou, sem nenhum, um par dela em dólar ou euro do catálogo.
 */
async function stableMarket(
  portfolioId: string,
  ticker: string,
  repository: PrismaPersonalPortfolioRepository,
): Promise<{ id: string; assetId: string } | null> {
  const [held] = await repository.findHeldInstruments(portfolioId, ticker);
  if (held) return held;
  const candidates: [string, string][] = [
    ['coinbase', `${ticker}-USD`],
    ['bybit', `${ticker}USDT`],
    ['binance', `${ticker}USDT`],
    ['bybit', `${ticker}USDC`],
    ['coinbase', `${ticker}-EUR`],
  ];
  for (const [source, symbol] of candidates) {
    const found = await repository.findInstrumentBySymbol(source, 'spot', symbol);
    if (found) return found;
  }
  return null;
}

/**
 * Uma venda tem de caber no que se tem nesse dia e não pode deixar a posição negativa em
 * nenhum ponto depois (uma venda com data para trás não pode "gastar" o que vendas
 * seguintes já venderam).
 */
async function assertCanSell(
  portfolioId: string,
  instrumentId: string,
  date: Date,
  quantity: number,
  repository: PrismaPersonalPortfolioRepository,
  externalAt: Date | null = null,
) {
  const sale = { kind: 'sell', quantity, date: new Date(isoDay(date)), externalAt, createdAt: new Date(), isNew: true };
  const rows = [
    ...(await repository.findPositionTransactions(portfolioId, instrumentId)).map((tx) => ({
      ...tx,
      quantity: Number(tx.quantity),
      isNew: false,
    })),
    sale,
  ].sort(compareLedger);

  let held = 0;
  let after = false;
  for (const row of rows) {
    if (row.isNew && quantity > held + 1e-9)
      throw new BadRequestException(`Só tens ${round(held, 8)} neste portefólio a ${isoDay(sale.date)} para vender`);
    after ||= row.isNew;
    held += (POSITION_SIGN[row.kind] ?? 0) * row.quantity;
    // Só daqui para a frente (o que já estava para trás não é desta venda)
    if (after && held < -1e-9)
      throw new BadRequestException(
        `Esta venda deixava a posição negativa a ${isoDay(row.date)}: há vendas depois dela que já contam com o que tens`,
      );
  }
}

/**
 * Uma compra ou venda à mão num portefólio da pessoa, como as da corretora: a linha da
 * posição (a quantidade e o preço com a comissão, `buy`/`sell`) e a do dinheiro
 * (`transfer_out`/`transfer_in`) no portefólio de onde ele sai ou para onde vai — o
 * próprio ou outro. Com dinheiro novo, junta-se o depósito (compra) ou o levantamento
 * (venda) no próprio, para a rentabilidade não contar o dinheiro como ganho. O mercado é
 * uma ação do Yahoo (criada da primeira vez) ou um par da Binance, da Coinbase ou da Bybit;
 * os fechos dele põem-se logo em dia. Num par cotado numa stablecoin do dólar paga-se com
 * ela (`asset`, em USD): o USDC que se tem num portefólio sai (ou entra, na venda) a 1
 * dólar, como a perna de dinheiro de uma ação. Sem dinheiro (`external`) é cripto que já se
 * tinha ou que sai para fora: entra (ou sai) com o valor dado, `in_kind`. Não se vende mais do que se tem no portefólio. Se o
 * dinheiro sai de (ou vai para) um portefólio com as regras de uma conta poupança na moeda
 * dele, conta como um levantamento (ou depósito) à mão: tem de as cumprir e, antes do fim
 * do prazo, grava a penalização.
 */
export async function createPositionTransaction(
  userId: string,
  portfolioId: string,
  dto: CreatePositionTransactionDto,
  repository: PrismaPersonalPortfolioRepository,
  stocks: StockPriceService,
  savings: PrismaPersonalSavingsRepository,
) {
  const portfolio = await repository.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  if (portfolio.source === 'api')
    throw new BadRequestException('Este portefólio vem de uma corretora e é só de leitura');

  const cashPortfolioId =
    dto.cash === 'portfolio' || dto.cash === 'asset' ? (dto.cashPortfolioId ?? portfolioId) : portfolioId;
  if (cashPortfolioId !== portfolioId) {
    const cashPortfolio = await repository.findPortfolio(userId, cashPortfolioId);
    if (!cashPortfolio) throw new NotFoundException('Portefólio do dinheiro não encontrado');
    if (cashPortfolio.source === 'api')
      throw new BadRequestException('O dinheiro não pode sair de um portefólio de uma corretora');
  }
  if ((dto.cash === 'asset' || dto.cash === 'external') && !dto.instrumentId)
    throw new BadRequestException('Pagar com cripto ou sem dinheiro só nos pares de cripto');

  const currency = await repository.findCurrency(dto.currencyId);
  if (!currency) throw new NotFoundException('Moeda não encontrada');

  // O mercado: uma ação do Yahoo ou um par de uma corretora de cripto
  let listing: { assetId: string; instrumentId: string };
  // Com `asset`: o mercado da stablecoin que sai (compra) ou entra (venda)
  let stable: { id: string; assetId: string } | null = null;
  if (dto.yahooSymbol) listing = await stocks.ensureYahooListing(dto.yahooSymbol.trim().toUpperCase());
  else {
    const market = await stocks.findMarket(dto.instrumentId!);
    if (!market || !CRYPTO_SOURCES.includes(market.source) || market.type !== 'spot')
      throw new BadRequestException('Escolhe um par à vista da Binance, da Coinbase ou da Bybit');
    listing = { assetId: market.assetId, instrumentId: market.id };
    if (dto.cash === 'asset') {
      const quote = market.quote.toUpperCase();
      if (!STABLE_USD.includes(quote) || currency.shortCode !== 'USD')
        throw new BadRequestException(
          'Paga-se com cripto num par cotado numa stablecoin do dólar (USDT, USDC…), em USD',
        );
      stable = await stableMarket(cashPortfolioId, quote, repository);
      if (!stable) throw new BadRequestException(`Não há nenhum mercado do ${quote} para o registar`);
      if (stable.assetId === listing.assetId) throw new BadRequestException('Não se paga uma moeda com ela própria');
    }
  }

  // O valor: a quantidade × o preço, com a comissão (paga-se na compra, desconta na venda).
  // As colunas são `Decimal` sem escala fixa: arredondar aos cêntimos estragava o preço de
  // quantidades pequenas (0,0004 BTC a 30 → 0,01 → preço 25)
  const fee = dto.fee ?? 0;
  const gross = dto.quantity * dto.price;
  const amount = round(dto.kind === 'buy' ? gross + fee : gross - fee, AMOUNT_DIGITS);
  if (amount <= 0) throw new BadRequestException('A comissão não pode ser igual ou maior do que o valor da venda');

  assertNotFuture(dto.date);
  const date = new Date(dto.date);
  const externalAt = transactionInstant(dto.date, dto.at);
  const notes = dto.notes?.trim() || null;
  // As pernas desta compra ou venda (a posição, o dinheiro, a stablecoin, o depósito) apagam-se juntas
  const base = { assetId: listing.assetId, date, externalAt, currencyId: currency.id, bankAccountId: null, groupId: randomUUID() };
  const rows: PortfolioTransactionData[] = [];
  const cashAsset = dto.cash === 'new' ? await repository.ensureCashAsset(currency) : null;
  // Dinheiro novo numa compra: primeiro entra
  if (cashAsset && dto.kind === 'buy')
    rows.push({ ...base, portfolioId, assetId: cashAsset.id, kind: 'deposit', quantity: amount, price: null, amount, notes });
  rows.push({
    ...base,
    portfolioId,
    instrumentId: listing.instrumentId,
    kind: dto.kind,
    quantity: dto.quantity,
    // Como nas da corretora: o preço com a comissão
    price: round(amount / dto.quantity, PRICE_DIGITS),
    amount,
    notes,
    // Sem dinheiro: o valor entra (ou sai) de fora, como um depósito (ou levantamento)
    externalType: dto.cash === 'external' ? IN_KIND : null,
  });
  if (stable)
    // A stablecoin que sai na compra (ou entra na venda), a 1 dólar: o total com a comissão
    rows.push({
      ...base,
      portfolioId: cashPortfolioId,
      assetId: stable.assetId,
      instrumentId: stable.id,
      kind: dto.kind === 'buy' ? 'sell' : 'buy',
      quantity: amount,
      price: 1,
      amount,
      notes,
    });
  else if (dto.cash !== 'external')
    rows.push({
      ...base,
      portfolioId: cashPortfolioId,
      instrumentId: listing.instrumentId,
      kind: dto.kind === 'buy' ? 'transfer_out' : 'transfer_in',
      quantity: amount,
      price: null,
      amount,
      notes,
    });
  // Dinheiro novo numa venda: o que se recebeu sai da carteira
  if (cashAsset && dto.kind === 'sell')
    rows.push({ ...base, portfolioId, assetId: cashAsset.id, kind: 'withdrawal', quantity: amount, price: null, amount, notes });

  // Uma de cada vez por mercado no portefólio: duas vendas ao mesmo tempo não podem ver as
  // duas a mesma quantidade. O backend corre num só processo, por isso chega uma fila em
  // memória (a verificação e a gravação ficam juntas dentro dela)
  const save = async () => {
    if (dto.kind === 'sell') await assertCanSell(portfolioId, listing.instrumentId, date, dto.quantity, repository, externalAt);
    // Paga-se com a stablecoin: tem de haver o suficiente dela nesse dia
    if (stable && dto.kind === 'buy') await assertCanSell(cashPortfolioId, stable.id, date, amount, repository, externalAt);
    // O dinheiro de um portefólio que já existe: as regras da conta poupança, se as tiver
    const move =
      dto.cash === 'portfolio'
        ? await checkSavingsMove(cashPortfolioId, currency.id, dto.kind === 'buy' ? 'withdrawal' : 'deposit', dto.date.slice(0, 10), amount, savings)
        : { plan: null, penalty: 0 };
    const saved = await repository.createTransactions(rows);
    const cashRow = saved.find((row) => row.portfolioId === cashPortfolioId && row.kind === 'transfer_out');
    if (move.plan && cashRow && move.penalty > 0) {
      const cash = await repository.ensureCashAsset(currency);
      await recordSavingsPenalty(savings, move.plan.portfolioId, cashRow, cash.id, move.penalty);
    }
    return saved;
  };
  // A moeda e a stablecoin, sempre por esta ordem (a stablecoin nunca é a moeda de um par pago com ela)
  // e, com o dinheiro de um portefólio, as regras da conta poupança dele (a mesma fila dos movimentos de dinheiro)
  const guarded = () => (dto.cash === 'portfolio' ? serializeByKey(`savings:${cashPortfolioId}`, save) : save());
  const created = await serializeByKey(`${portfolioId}:${listing.instrumentId}`, () =>
    stable ? serializeByKey(`${cashPortfolioId}:${stable.id}`, guarded) : guarded(),
  );
  // Os fechos deste mercado, até hoje (em fundo: a resposta não espera)
  void stocks.syncPrices(stable ? [listing.instrumentId, stable.id] : [listing.instrumentId]);
  return created;
}

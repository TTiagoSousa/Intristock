import { isoDay } from 'src/utils/dates';
import { transactionInstant } from './transactionInstant';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { StockPriceService } from 'src/market-data/stock-price.service';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { PortfolioTransactionData } from '../repositories/personal-portfolio-repository';
import { CreatePositionTransactionDto } from '../dto/personal-portfolio.dto';
import { compareLedger, POSITION_SIGN } from './portfolioLedger';
import { serializeByKey } from './serializeByKey';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { checkSavingsMove } from './savings/checkSavingsMove';
import { recordSavingsPenalty } from './savings/recordSavingsPenalty';

// Os mercados de cripto que se escolhem à mão
const CRYPTO_SOURCES = ['binance', 'coinbase'];
// As casas do valor e do preço (as colunas são `Decimal` do Prisma, 65 dígitos com 30 casas)
const AMOUNT_DIGITS = 8;
const PRICE_DIGITS = 10;
const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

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
 * uma ação do Yahoo (criada da primeira vez) ou um par da Binance ou da Coinbase; os
 * fechos dele põem-se logo em dia. Não se vende mais do que se tem no portefólio. Se o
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

  const cashPortfolioId = dto.cash === 'portfolio' ? (dto.cashPortfolioId ?? portfolioId) : portfolioId;
  if (cashPortfolioId !== portfolioId) {
    const cashPortfolio = await repository.findPortfolio(userId, cashPortfolioId);
    if (!cashPortfolio) throw new NotFoundException('Portefólio do dinheiro não encontrado');
    if (cashPortfolio.source === 'api')
      throw new BadRequestException('O dinheiro não pode sair de um portefólio de uma corretora');
  }

  const currency = await repository.findCurrency(dto.currencyId);
  if (!currency) throw new NotFoundException('Moeda não encontrada');

  // O mercado: uma ação do Yahoo ou um par de uma corretora de cripto
  let listing: { assetId: string; instrumentId: string };
  if (dto.yahooSymbol) listing = await stocks.ensureYahooListing(dto.yahooSymbol.trim().toUpperCase());
  else {
    const market = await stocks.findMarket(dto.instrumentId!);
    if (!market || !CRYPTO_SOURCES.includes(market.source) || market.type !== 'spot')
      throw new BadRequestException('Escolhe um par à vista da Binance ou da Coinbase');
    listing = { assetId: market.assetId, instrumentId: market.id };
  }

  // O valor: a quantidade × o preço, com a comissão (paga-se na compra, desconta na venda).
  // As colunas são `Decimal` sem escala fixa: arredondar aos cêntimos estragava o preço de
  // quantidades pequenas (0,0004 BTC a 30 → 0,01 → preço 25)
  const fee = dto.fee ?? 0;
  const gross = dto.quantity * dto.price;
  const amount = round(dto.kind === 'buy' ? gross + fee : gross - fee, AMOUNT_DIGITS);
  if (amount <= 0) throw new BadRequestException('A comissão não pode ser igual ou maior do que o valor da venda');

  const date = new Date(dto.date);
  const externalAt = transactionInstant(dto.date, dto.at);
  const notes = dto.notes?.trim() || null;
  const base = { assetId: listing.assetId, date, externalAt, currencyId: currency.id, bankAccountId: null };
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
  });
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
  const created = await serializeByKey(`${portfolioId}:${listing.instrumentId}`, async () => {
    if (dto.kind === 'sell') await assertCanSell(portfolioId, listing.instrumentId, date, dto.quantity, repository, externalAt);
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
  });
  // Os fechos deste mercado, até hoje (em fundo: a resposta não espera)
  void stocks.syncPrices([listing.instrumentId]);
  return created;
}

import { randomUUID } from 'crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { PortfolioTransactionData } from '../repositories/personal-portfolio-repository';
import { SellGoodsDto } from '../dto/goods.dto';
import { IN_KIND } from './portfolioLedger';
import { goodsState } from './goodsState';
import { assertGoodsDate } from './assertGoodsDate';
import { serializeByKey } from './serializeByKey';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { checkSavingsMove } from './savings/checkSavingsMove';

const round = (value: number) => Math.round(value * 100) / 100;

/**
 * Vende um bem pelo preço escrito à mão, no portefólio onde está. O dinheiro vai para o
 * próprio portefólio e sai logo (dinheiro novo: o levantamento), para outro portefólio, ou
 * para nenhum — e aí o valor sai para fora (`in_kind`). A data é entre a entrada e hoje.
 * A atualização automática pára. Uma venda de cada vez por bem (`serializeByKey`): a
 * verificação de que ainda não foi vendido e a gravação ficam juntas, por isso um clique
 * duplo não o vende duas vezes. O dinheiro que entra num portefólio com as regras de uma
 * conta poupança na moeda dele é um depósito como os à mão (tem de as cumprir).
 */
export function sellGoods(
  userId: string,
  assetId: string,
  dto: SellGoodsDto,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  return serializeByKey(`goods:${assetId}`, () => sell(userId, assetId, dto, repository, savings));
}

async function sell(
  userId: string,
  assetId: string,
  dto: SellGoodsDto,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const asset = await repository.findGoodsAsset(userId, assetId);
  if (!asset) throw new NotFoundException('Bem não encontrado');
  const { position, buy } = await goodsState(userId, assetId, repository);
  if (!buy || position.quantity <= 0) throw new BadRequestException('Este bem já foi vendido');

  const date = new Date(dto.date);
  assertGoodsDate(date, buy.date, 'sale');

  const portfolioId = buy.portfolioId;
  const amount = round(dto.price);
  const cash = amount > 0 ? dto.cash : 'none';
  const cashPortfolioId = cash === 'portfolio' ? (dto.cashPortfolioId ?? portfolioId) : portfolioId;
  if (cashPortfolioId !== portfolioId) {
    const cashPortfolio = await repository.findPortfolio(userId, cashPortfolioId);
    if (!cashPortfolio) throw new NotFoundException('Portefólio do dinheiro não encontrado');
    if (cashPortfolio.source === 'api') throw new BadRequestException('O dinheiro não pode ir para um portefólio de uma corretora');
  }

  if (cash === 'portfolio') await checkSavingsMove(cashPortfolioId, buy.currencyId, 'deposit', dto.date.slice(0, 10), amount, savings);

  const base = { assetId, date, currencyId: buy.currencyId, bankAccountId: null, notes: dto.notes?.trim() || null, groupId: randomUUID() };
  const rows: PortfolioTransactionData[] = [
    {
      ...base,
      portfolioId,
      kind: 'sell',
      quantity: position.quantity,
      price: round(amount / position.quantity),
      amount,
      externalType: cash === 'none' ? IN_KIND : null,
    },
  ];
  if (cash !== 'none') rows.push({ ...base, portfolioId: cashPortfolioId, kind: 'transfer_in', quantity: amount, price: null, amount });
  if (cash === 'new') {
    const cashAsset = await repository.ensureCashAsset(buy.currency);
    rows.push({ ...base, portfolioId, assetId: cashAsset.id, kind: 'withdrawal', quantity: amount, price: null, amount });
  }
  await repository.createTransactions(rows);
  await repository.updateGoodsAsset(assetId, { valuationEveryDays: null, valuationNextAt: null });
  return { assetId, sold: amount, cashPortfolioId: cash === 'portfolio' ? cashPortfolioId : null };
}

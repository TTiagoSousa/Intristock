import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { CreateCashTransactionDto } from '../dto/personal-portfolio.dto';
import { transactionInstant } from './transactionInstant';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { assertSavingsMove } from './savings/assertSavingsMove';
import { SAVINGS_PENALTY } from './savings/planSchedule';

/**
 * Grava uma transação de dinheiro passivo num portefólio da pessoa. O ativo é o
 * dinheiro da moeda (criado da primeira vez); a quantidade é o próprio valor e
 * não há preço. A conta poupança, se vier, é uma das contas pessoais, na mesma moeda. Num portefólio com as regras
 * de uma conta poupança (na moeda dela), um depósito ou levantamento tem de as cumprir, e um levantamento antes do
 * fim do prazo grava também a penalização (uma comissão que se corrige).
 */
export async function createCashTransaction(
  userId: string,
  portfolioId: string,
  dto: CreateCashTransactionDto,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const portfolio = await repository.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  // Os de uma corretora mantém-nos a ligação
  if (portfolio.source === 'api')
    throw new BadRequestException('Este portefólio vem de uma corretora e é só de leitura');

  const currency = await repository.findCurrency(dto.currencyId);
  if (!currency) throw new NotFoundException('Moeda não encontrada');

  if (dto.bankAccountId) {
    const account = await repository.findUserBankAccount(
      userId,
      dto.bankAccountId,
    );
    if (!account) throw new NotFoundException('Conta bancária não encontrada');
    if (account.currencyId !== currency.id)
      throw new BadRequestException(
        'A conta tem de estar na moeda da transação',
      );
  }

  const externalAt = transactionInstant(dto.date, dto.at);
  const plan = await savings.findPlan(portfolioId);
  const savingsPlan = plan && plan.currencyId === currency.id ? plan : null;
  const penalty = savingsPlan ? await assertSavingsMove(savingsPlan, dto.kind, dto.date.slice(0, 10), dto.amount, savings) : 0;
  const asset = await repository.ensureCashAsset(currency);
  const created = await repository.createTransaction({
    portfolioId,
    assetId: asset.id,
    kind: dto.kind,
    date: new Date(dto.date),
    externalAt,
    quantity: dto.amount,
    price: null,
    amount: dto.amount,
    currencyId: currency.id,
    bankAccountId: dto.bankAccountId ?? null,
    notes: dto.notes?.trim() || null,
  });
  if (savingsPlan && penalty > 0) {
    const date = new Date(dto.date);
    await savings.createPenalty(savingsPlan.portfolioId, `penalty:${created.id}`, date, penalty, {
      portfolioId,
      assetId: asset.id,
      kind: 'fee',
      date,
      externalAt,
      quantity: penalty,
      price: null,
      amount: penalty,
      currencyId: currency.id,
      bankAccountId: dto.bankAccountId ?? null,
      notes: null,
      externalType: SAVINGS_PENALTY,
    });
  }
  return { ...created, penalty };
}

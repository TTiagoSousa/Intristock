import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import { CreateCashTransactionDto } from '../dto/personal-portfolio.dto';
import { assertNotFuture, transactionInstant } from './transactionInstant';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { checkSavingsMove } from './savings/checkSavingsMove';
import { recordSavingsPenalty } from './savings/recordSavingsPenalty';
import { serializeByKey } from './serializeByKey';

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

  assertNotFuture(dto.date);
  const externalAt = transactionInstant(dto.date, dto.at);
  const asset = await repository.ensureCashAsset(currency);
  // As regras da conta poupança e a gravação juntas, uma de cada vez por portefólio: dois levantamentos ao mesmo tempo
  // não veem os dois o mesmo saldo
  return serializeByKey(`savings:${portfolioId}`, async () => {
    const { plan, penalty } = await checkSavingsMove(portfolioId, currency.id, dto.kind, dto.date.slice(0, 10), dto.amount, savings);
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
    if (plan) await recordSavingsPenalty(savings, plan.portfolioId, created, asset.id, penalty);
    return { ...created, penalty };
  });
}

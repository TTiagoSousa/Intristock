import { BadRequestException, NotFoundException } from '@nestjs/common';
import { isoDay } from 'src/utils/dates';
import type { UpdateCashTransactionDto } from '../dto/personal-savings.dto';
import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { CASH_TRANSACTION_KINDS } from '../dto/personal-portfolio.dto';
import { assertSavingsMove } from './savings/assertSavingsMove';
import { assertNotFuture, transactionInstant } from './transactionInstant';
import { IN_KIND } from './portfolioLedger';

/**
 * Uma transação de dinheiro que se pode corrigir ou apagar: de um portefólio manual da pessoa, do dinheiro (não a
 * perna de dinheiro de uma compra, nem de um bem) — as que a conta poupança gravou também.
 */
export async function findEditableCashTransaction(userId: string, transactionId: string, savings: PrismaPersonalSavingsRepository) {
  const tx = await savings.findTransaction(transactionId);
  if (!tx || tx.portfolio.userId !== userId) throw new NotFoundException('Transação não encontrada');
  if (tx.portfolio.source === 'api' || tx.connectionId)
    throw new BadRequestException('Esta transação vem de uma corretora e é só de leitura');
  const cashKind = (CASH_TRANSACTION_KINDS as readonly string[]).includes(tx.kind);
  const savingsTransfer = !!tx.savingsPeriodId && (tx.kind === 'transfer_in' || tx.kind === 'transfer_out');
  if (tx.asset.subClass !== 'cash' || tx.externalType === IN_KIND || (!cashKind && !savingsTransfer) || (tx.instrumentId && !tx.savingsPeriodId))
    throw new BadRequestException('Só se corrigem aqui as transações de dinheiro');
  return tx;
}

/**
 * Corrige o valor, o dia (e a hora), as notas ou a conta. Num depósito ou levantamento de uma conta poupança vê as
 * regras outra vez; uma que a conta gravou passa a corrigida (o motor não lhe mexe mais, até se repor).
 */
export async function updateCashTransaction(
  userId: string,
  transactionId: string,
  dto: UpdateCashTransactionDto,
  portfolios: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const tx = await findEditableCashTransaction(userId, transactionId, savings);
  const date = dto.date ? dto.date.slice(0, 10) : isoDay(tx.date);
  if (dto.date) assertNotFuture(date);
  const amount = dto.amount ?? Number(tx.amount);

  if (dto.bankAccountId) {
    const account = await portfolios.findUserBankAccount(userId, dto.bankAccountId);
    if (!account) throw new NotFoundException('Conta bancária não encontrada');
    if (account.currencyId !== tx.currencyId) throw new BadRequestException('A conta tem de estar na moeda da transação');
  }
  const plan = !tx.savingsPeriodId ? await savings.findPlan(tx.portfolioId) : null;
  if (plan && plan.currencyId === tx.currencyId) await assertSavingsMove(plan, tx.kind, date, amount, savings, tx.id);

  const dateChanged = date !== isoDay(tx.date);
  // Mudar só o dia leva a hora que tinha para o dia novo (a mesma distância à meia-noite UTC)
  const keptAt =
    tx.externalAt && dateChanged
      ? new Date(
          new Date(`${date}T00:00:00.000Z`).getTime() + (tx.externalAt.getTime() - new Date(`${isoDay(tx.date)}T00:00:00.000Z`).getTime()),
        ).toISOString()
      : tx.externalAt?.toISOString();
  await savings.updateTransaction(tx.id, {
    amount,
    quantity: amount,
    ...(dto.date || dto.at !== undefined
      ? { date: new Date(`${date}T00:00:00.000Z`), externalAt: transactionInstant(date, dto.at === undefined ? keptAt : dto.at) }
      : {}),
    ...(dateChanged ? { rateHour: await savings.rateHourFor(new Date(`${date}T00:00:00.000Z`)) } : {}),
    ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
    ...(dto.bankAccountId !== undefined ? { bankAccountId: dto.bankAccountId } : {}),
  });
  if (tx.savingsPeriod && tx.savingsPeriod.status !== 'skipped') await savings.setPeriodStatus(tx.savingsPeriod.id, 'edited');
  return { portfolioIds: [tx.portfolioId, tx.savingsPeriod?.planId].filter((id): id is string => !!id) };
}

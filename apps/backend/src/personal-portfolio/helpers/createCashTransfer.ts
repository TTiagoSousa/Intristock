import { randomUUID } from 'node:crypto';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import type { CreateCashTransferDto } from '../dto/personal-portfolio.dto';
import type { PrismaPersonalPortfolioRepository } from '../repositories/prisma/prisma-personal-portfolio-repository';
import type { PrismaPersonalSavingsRepository } from '../repositories/prisma/prisma-personal-savings-repository';
import { CASH_SIGN } from './portfolioLedger';
import { planSchedule } from './savings/planSchedule';
import { checkSavingsMove } from './savings/checkSavingsMove';
import { recordSavingsPenalty } from './savings/recordSavingsPenalty';
import { assertNotFuture, transactionInstant } from './transactionInstant';
import { serializeByKey } from './serializeByKey';

export const CASH_TRANSFER = 'cash_transfer';

const round2 = (value: number) => Math.round(value * 100) / 100;

/**
 * Passa dinheiro de um portefólio manual para outro, na mesma moeda: um valor ou tudo o que há no de origem nesse dia
 * (numa conta poupança, o saldo do motor; senão, a soma das transações de dinheiro). Nunca mais do que há. Grava o
 * `transfer_out` e o `transfer_in` juntos, com o mesmo `groupId` (apagam-se juntos) e o `externalType` `cash_transfer`;
 * o total dos portefólios não muda. As regras de uma conta poupança valem dos dois lados: sair é um levantamento (antes
 * do fim do prazo grava a penalização), entrar é um reforço.
 */
export async function createCashTransfer(
  userId: string,
  fromPortfolioId: string,
  dto: CreateCashTransferDto,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  if (fromPortfolioId === dto.toPortfolioId)
    throw new BadRequestException(
      'Escolhe outro portefólio para onde vai o dinheiro',
    );
  const [from, to] = await Promise.all([
    repository.findPortfolio(userId, fromPortfolioId),
    repository.findPortfolio(userId, dto.toPortfolioId),
  ]);
  if (!from || !to) throw new NotFoundException('Portefólio não encontrado');
  if (from.source === 'api' || to.source === 'api')
    throw new BadRequestException(
      'Um portefólio de uma corretora é só de leitura',
    );
  if (!dto.all && !dto.amount)
    throw new BadRequestException('Diz quanto passa, ou escolhe tudo');

  const currency = await repository.findCurrency(dto.currencyId);
  if (!currency) throw new NotFoundException('Moeda não encontrada');
  assertNotFuture(dto.date);
  const day = dto.date.slice(0, 10);
  const date = new Date(`${day}T00:00:00.000Z`);
  const externalAt = transactionInstant(dto.date, dto.at);
  const asset = await repository.ensureCashAsset(currency);
  const notes = dto.notes?.trim() || null;

  // Os dois portefólios um de cada vez (pela ordem do id, para duas transferências ao contrário não se prenderem)
  const [first, second] = [fromPortfolioId, dto.toPortfolioId].sort();
  return serializeByKey(`savings:${first}`, () =>
    serializeByKey(`savings:${second}`, async () => {
      const balance = await cashBalanceAt(
        fromPortfolioId,
        currency.id,
        day,
        repository,
        savings,
      );
      const amount = round2(dto.all ? balance : (dto.amount ?? 0));
      if (amount <= 0)
        throw new BadRequestException(
          `Não há ${currency.shortCode} em «${from.name}» a ${day}`,
        );
      if (amount > balance + 0.005)
        throw new BadRequestException(
          `Só há ${balance.toFixed(2)} ${currency.shortCode} em «${from.name}» a ${day}`,
        );

      const out = await checkSavingsMove(
        fromPortfolioId,
        currency.id,
        'withdrawal',
        day,
        amount,
        savings,
      );
      await checkSavingsMove(
        dto.toPortfolioId,
        currency.id,
        'deposit',
        day,
        amount,
        savings,
      );

      const base = {
        assetId: asset.id,
        date,
        externalAt,
        quantity: amount,
        price: null,
        amount,
        currencyId: currency.id,
        bankAccountId: null,
        notes,
        groupId: randomUUID(),
        externalType: CASH_TRANSFER,
      };
      const saved = await repository.createTransactions([
        { ...base, portfolioId: fromPortfolioId, kind: 'transfer_out' },
        { ...base, portfolioId: dto.toPortfolioId, kind: 'transfer_in' },
      ]);
      const sent = saved.find((row) => row.kind === 'transfer_out');
      if (out.plan && sent && out.penalty > 0)
        await recordSavingsPenalty(
          savings,
          out.plan.portfolioId,
          sent,
          asset.id,
          out.penalty,
        );
      return {
        amount,
        penalty: out.penalty,
        portfolioIds: [fromPortfolioId, dto.toPortfolioId],
      };
    }),
  );
}

/** O dinheiro de uma moeda num portefólio num dia: o saldo da conta poupança (na moeda dela) ou a soma das transações. */
async function cashBalanceAt(
  portfolioId: string,
  currencyId: string,
  day: string,
  repository: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const plan = await savings.findPlan(portfolioId);
  if (plan && plan.currencyId === currencyId) {
    const [moves, periods] = await Promise.all([
      savings.findMoves(portfolioId, currencyId),
      savings.findPeriods(portfolioId),
    ]);
    return round2(planSchedule(plan, moves, periods, day).balance);
  }
  const sums = await repository.sumCashByKind(
    portfolioId,
    currencyId,
    new Date(`${day}T00:00:00.000Z`),
  );
  return round2(
    sums.reduce(
      (total, row) => total + (CASH_SIGN[row.kind] ?? 0) * row.amount,
      0,
    ),
  );
}

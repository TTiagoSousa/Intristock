import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';
import { rateHourForDate } from 'src/currency/helpers/rateHourForDate';
import { PortfolioTransactionData } from '../personal-portfolio-repository';

// Quantas linhas por escrita em lote (abaixo do limite de parâmetros do Postgres)
const WRITE_CHUNK = 1000;
// O tempo máximo da transação que põe os períodos em dia
const APPLY_TIMEOUT_MS = 120_000;

const chunks = <T>(list: T[], size: number) => {
  const out: T[][] = [];
  for (let index = 0; index < list.length; index += size) out.push(list.slice(index, index + size));
  return out;
};

// Um plano com as taxas (pela data) e os reforços programados
const PLAN_INCLUDE = {
  rates: { orderBy: { fromDate: 'asc' as const } },
  contributions: { orderBy: { createdAt: 'asc' as const } },
  currency: { select: { id: true, name: true, shortCode: true, symbol: true, rate: true } },
  portfolio: { select: { id: true, name: true, userId: true, source: true } },
};

export type SavingsPlanRecord = Prisma.PersonalSavingsPlanGetPayload<{ include: typeof PLAN_INCLUDE }>;

// Um período com as transações dele (o valor que ficou)
const PERIOD_INCLUDE = {
  transactions: {
    select: { id: true, portfolioId: true, kind: true, amount: true, externalType: true, date: true },
  },
};

export type SavingsPeriodRecord = Prisma.PersonalSavingsPeriodGetPayload<{ include: typeof PERIOD_INCLUDE }>;

export type SavingsPlanWrite = Omit<
  Prisma.PersonalSavingsPlanUncheckedCreateInput,
  'portfolioId' | 'rates' | 'contributions' | 'periods' | 'createdAt' | 'updatedAt'
>;

export type SavingsRateWrite = Omit<Prisma.PersonalSavingsRateUncheckedCreateInput, 'id' | 'planId' | 'createdAt'>;

export type SavingsContributionWrite = Omit<
  Prisma.PersonalSavingsContributionUncheckedCreateInput,
  'planId' | 'createdAt'
>;

/** Um período a gravar com as transações dele (as que já tinha saem). */
export type SavingsPeriodWrite = {
  kind: string;
  key: string;
  startDate: Date | null;
  date: Date;
  computedGross: number;
  computedTax: number;
  ratePct: number | null;
  /** Vazio: o estado fica (um período novo entra `auto`). */
  status?: string;
  /** Nulo: só atualiza o calculado (corrigido ou apagado à mão, as transações não se mexem). */
  transactions: Omit<PortfolioTransactionData, 'savingsPeriodId'>[] | null;
};

/** As contas poupança (`PersonalSavingsPlan`) e o que elas gravam sozinhas. */
@Injectable()
export class PrismaPersonalSavingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPlan(portfolioId: string): Promise<SavingsPlanRecord | null> {
    return this.prisma.personalSavingsPlan.findUnique({ where: { portfolioId }, include: PLAN_INCLUDE });
  }

  async findPlans(): Promise<SavingsPlanRecord[]> {
    return this.prisma.personalSavingsPlan.findMany({ include: PLAN_INCLUDE });
  }

  async findPeriods(planId: string): Promise<SavingsPeriodRecord[]> {
    return this.prisma.personalSavingsPeriod.findMany({
      where: { planId },
      orderBy: [{ date: 'asc' }, { key: 'asc' }],
      include: PERIOD_INCLUDE,
    });
  }

  async findPeriod(periodId: string) {
    return this.prisma.personalSavingsPeriod.findUnique({ where: { id: periodId }, include: PERIOD_INCLUDE });
  }

  /**
   * Os movimentos do saldo que não vêm do motor: as transações de dinheiro do portefólio na moeda da conta, menos as
   * que ela própria gravou (as penalizações contam: são um custo, não um juro). Com sinal pelo `CASH_SIGN`.
   */
  async findMoves(planId: string, currencyId: string) {
    return this.prisma.personalPortfolioTransaction.findMany({
      where: {
        portfolioId: planId,
        currencyId,
        OR: [{ savingsPeriodId: null }, { savingsPeriod: { planId: { not: planId } } }, { externalType: 'savings_penalty' }],
      },
      select: { id: true, kind: true, amount: true, date: true, externalType: true },
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async findTransaction(transactionId: string) {
    return this.prisma.personalPortfolioTransaction.findUnique({
      where: { id: transactionId },
      include: {
        portfolio: { select: { id: true, userId: true, source: true } },
        asset: { select: { subClass: true } },
        savingsPeriod: { select: { id: true, planId: true, kind: true, status: true } },
      },
    });
  }

  /** Grava o plano (cria ou substitui), as taxas e os reforços (pelo id: os que saem apagam-se). */
  async savePlan(
    portfolioId: string,
    plan: SavingsPlanWrite,
    rates: SavingsRateWrite[],
    contributions: SavingsContributionWrite[],
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.personalSavingsPlan.upsert({
        where: { portfolioId },
        create: { ...plan, portfolioId },
        update: { ...plan, lastError: null },
      });
      await tx.personalSavingsRate.deleteMany({ where: { planId: portfolioId } });
      await tx.personalSavingsRate.createMany({ data: rates.map((rate) => ({ ...rate, planId: portfolioId })) });
      const keep = contributions.map((c) => c.id).filter((id): id is string => !!id);
      await tx.personalSavingsContribution.deleteMany({ where: { planId: portfolioId, id: { notIn: keep } } });
      for (const contribution of contributions) {
        const { id, ...data } = contribution;
        if (id) await tx.personalSavingsContribution.update({ where: { id }, data });
        else await tx.personalSavingsContribution.create({ data: { ...data, planId: portfolioId } });
      }
    });
  }

  async findContributionIds(planId: string) {
    const rows = await this.prisma.personalSavingsContribution.findMany({ where: { planId }, select: { id: true } });
    return new Set(rows.map((row) => row.id));
  }

  /** Apaga o plano e os períodos; as transações que gravou ficam, como se fossem à mão. */
  async deletePlan(portfolioId: string) {
    await this.prisma.personalSavingsPlan.delete({ where: { portfolioId } });
  }

  /**
   * Põe os períodos em dia numa transação: grava os novos e os que mudaram (as transações deles saem e entram outra
   * vez, com a hora das cotações só nas de hoje) e apaga os que já não existem.
   */
  async applyPeriods(planId: string, writes: SavingsPeriodWrite[], removeIds: string[], syncedAt: Date) {
    // A hora das cotações: só as de hoje a levam (`rateHourForDate`), por isso lê-se uma vez
    const today = new Date().toISOString().slice(0, 10);
    const todayHour = writes.some((write) => write.transactions?.some((row) => row.date.toISOString().slice(0, 10) === today))
      ? await rateHourForDate(this.prisma, new Date())
      : null;
    const rateHourOf = (date: Date) => (date.toISOString().slice(0, 10) === today ? todayHour : null);

    return this.prisma.$transaction(
      async (tx) => {
        if (removeIds.length) {
          await tx.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: { in: removeIds } } });
          await tx.personalSavingsPeriod.deleteMany({ where: { id: { in: removeIds }, planId } });
        }
        // Os que já existem atualizam-se um a um (o estado fica: um corrigido ou apagado à mão
        // só muda o calculado); os novos entram de uma vez, com o id já escolhido
        const existing = new Map(
          (
            await tx.personalSavingsPeriod.findMany({
              where: { planId, key: { in: writes.map((write) => write.key) } },
              select: { id: true, key: true },
            })
          ).map((period) => [period.key, period.id]),
        );
        const created: Prisma.PersonalSavingsPeriodCreateManyInput[] = [];
        const replaced: string[] = [];
        const rows: Prisma.PersonalPortfolioTransactionCreateManyInput[] = [];
        for (const write of writes) {
          const { transactions, ...data } = write;
          let id = existing.get(write.key);
          if (id) {
            await tx.personalSavingsPeriod.update({ where: { id }, data });
            if (transactions) replaced.push(id);
          } else {
            id = randomUUID();
            created.push({ ...data, id, planId });
          }
          for (const row of transactions ?? [])
            rows.push({ ...row, valuationReport: undefined, savingsPeriodId: id, rateHour: rateHourOf(row.date) });
        }
        for (const ids of chunks(replaced, WRITE_CHUNK))
          await tx.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: { in: ids } } });
        for (const data of chunks(created, WRITE_CHUNK)) await tx.personalSavingsPeriod.createMany({ data });
        for (const data of chunks(rows, WRITE_CHUNK)) await tx.personalPortfolioTransaction.createMany({ data });
        await tx.personalSavingsPlan.update({ where: { portfolioId: planId }, data: { syncedAt, lastError: null } });
      },
      // A primeira volta de uma conta antiga grava anos de períodos: mais do que os 5 s de omissão
      { maxWait: 10_000, timeout: APPLY_TIMEOUT_MS },
    );
  }

  async markError(planId: string, message: string) {
    await this.prisma.personalSavingsPlan.update({ where: { portfolioId: planId }, data: { lastError: message.slice(0, 500) } });
  }

  /** Um recebimento de juros confirmado: as linhas do período trocam-se pelas que a pessoa disse. */
  async confirmPeriod(periodId: string, rows: Omit<PortfolioTransactionData, 'savingsPeriodId'>[]) {
    const rateHour = rows.length ? await rateHourForDate(this.prisma, rows[0].date) : null;
    await this.prisma.$transaction([
      this.prisma.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: periodId } }),
      this.prisma.personalPortfolioTransaction.createMany({
        data: rows.map((row) => ({ ...row, valuationReport: undefined, savingsPeriodId: periodId, rateHour })),
      }),
      this.prisma.personalSavingsPeriod.update({ where: { id: periodId }, data: { status: 'confirmed' } }),
    ]);
  }

  async setPeriodStatus(periodId: string, status: 'auto' | 'edited' | 'skipped') {
    await this.prisma.personalSavingsPeriod.update({ where: { id: periodId }, data: { status } });
  }

  /** Volta o período ao motor: as transações saem e a próxima volta grava-as outra vez. */
  async resetPeriod(periodId: string, status: 'auto' | 'proposed' = 'auto') {
    await this.prisma.$transaction([
      this.prisma.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: periodId } }),
      this.prisma.personalSavingsPeriod.update({ where: { id: periodId }, data: { status } }),
    ]);
  }

  /** Apaga as linhas de um período (apagou-se a principal) e marca-o como apagado, para não voltar. */
  async skipPeriod(periodId: string) {
    await this.prisma.$transaction([
      this.prisma.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: periodId } }),
      this.prisma.personalSavingsPeriod.update({ where: { id: periodId }, data: { status: 'skipped' } }),
    ]);
  }

  /** Uma penalização: o período e a comissão dele. */
  async createPenalty(planId: string, key: string, date: Date, amount: number, row: Omit<PortfolioTransactionData, 'savingsPeriodId'>) {
    const rateHour = await rateHourForDate(this.prisma, date);
    return this.prisma.$transaction(async (tx) => {
      const period = await tx.personalSavingsPeriod.create({
        data: { planId, kind: 'penalty', key, date, computedGross: amount, computedTax: 0 },
        select: { id: true },
      });
      await tx.personalPortfolioTransaction.create({
        data: { ...row, valuationReport: undefined, savingsPeriodId: period.id, rateHour },
      });
    });
  }

  /** Um período e as linhas dele (uma penalização que se apaga). */
  async deletePeriod(periodId: string) {
    await this.prisma.$transaction([
      this.prisma.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: periodId } }),
      this.prisma.personalSavingsPeriod.delete({ where: { id: periodId } }),
    ]);
  }

  /** A penalização de um levantamento (pela chave), para sair com ele. */
  async deletePenaltyOf(planId: string, transactionId: string) {
    const period = await this.prisma.personalSavingsPeriod.findUnique({
      where: { planId_key: { planId, key: `penalty:${transactionId}` } },
      select: { id: true },
    });
    if (!period) return;
    await this.prisma.$transaction([
      this.prisma.personalPortfolioTransaction.deleteMany({ where: { savingsPeriodId: period.id } }),
      this.prisma.personalSavingsPeriod.delete({ where: { id: period.id } }),
    ]);
  }

  async updateTransaction(transactionId: string, data: Prisma.PersonalPortfolioTransactionUncheckedUpdateInput) {
    await this.prisma.personalPortfolioTransaction.update({ where: { id: transactionId }, data });
  }

  async deleteTransaction(transactionId: string) {
    await this.prisma.personalPortfolioTransaction.delete({ where: { id: transactionId } });
  }

  rateHourFor(date: Date) {
    return rateHourForDate(this.prisma, date);
  }

  /** Os avisos já mandados (pela chave em `data.key`), para não repetir. */
  async findSentNotificationKeys(kind: string, keys: string[]) {
    if (!keys.length) return new Set<string>();
    const rows = await this.prisma.notification.findMany({
      where: { kind, OR: keys.map((key) => ({ data: { path: ['key'], equals: key } })) },
      select: { data: true },
    });
    return new Set(rows.map((row) => (row.data as { key?: string }).key ?? ''));
  }

  async findManualPortfolio(userId: string, portfolioId: string) {
    return this.prisma.personalPortfolio.findFirst({
      where: { id: portfolioId, userId, source: 'manual' },
      select: { id: true, name: true },
    });
  }
}

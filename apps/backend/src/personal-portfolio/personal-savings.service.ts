import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { isoDay } from 'src/utils/dates';
import { PrismaPersonalPortfolioRepository } from './repositories/prisma/prisma-personal-portfolio-repository';
import { PrismaPersonalSavingsRepository } from './repositories/prisma/prisma-personal-savings-repository';
import type { ConfirmSavingsPeriodDto, SavingsPlanDto, UpdateCashTransactionDto } from './dto/personal-savings.dto';
import { findSavingsPlan } from './helpers/savings/findSavingsPlan';
import { saveSavingsPlan } from './helpers/savings/saveSavingsPlan';
import { confirmedInterestRows, syncSavingsPlan } from './helpers/savings/syncSavingsPlan';
import { planSchedule } from './helpers/savings/planSchedule';
import { round2 } from './helpers/savings/savingsSchedule';
import { updateCashTransaction } from './helpers/updateCashTransaction';
import { deleteCashTransaction } from './helpers/deleteCashTransaction';

/**
 * As contas poupança e os depósitos a prazo: as regras de cada uma num portefólio manual, e o que gravam sozinhas (os
 * juros, os reforços programados, o fim do prazo). Cada conta põe-se em dia uma de cada vez (o backend corre num só
 * processo, por isso chega uma fila em memória).
 */
@Injectable()
export class PersonalSavingsService {
  private readonly logger = new Logger(PersonalSavingsService.name);
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    private readonly portfolios: PrismaPersonalPortfolioRepository,
    private readonly savings: PrismaPersonalSavingsRepository,
  ) {}

  /** A conta de um portefólio; se não se pôs em dia hoje, primeiro põe-se. */
  async find(userId: string, portfolioId: string) {
    const plan = await this.savings.findPlan(portfolioId);
    if (plan && plan.portfolio.userId === userId && (!plan.syncedAt || isoDay(plan.syncedAt) < isoDay(new Date())))
      await this.sync(portfolioId).catch(() => undefined);
    return findSavingsPlan(userId, portfolioId, this.portfolios, this.savings);
  }

  async save(userId: string, portfolioId: string, dto: SavingsPlanDto, dryRun: boolean) {
    const result = await this.serialize(portfolioId, () => saveSavingsPlan(userId, portfolioId, dto, dryRun, this.portfolios, this.savings));
    if (!result.saved) return result;
    await this.sync(portfolioId);
    return this.find(userId, portfolioId);
  }

  // As regras saem; as transações que a conta gravou ficam, como se fossem à mão
  async remove(userId: string, portfolioId: string) {
    const plan = await this.ownPlan(userId, portfolioId);
    await this.serialize(portfolioId, () => this.savings.deletePlan(plan.portfolioId));
    return { deleted: true };
  }

  // Um período corrigido ou apagado volta ao que o motor calcula
  async resetPeriod(userId: string, portfolioId: string, periodId: string) {
    const plan = await this.ownPlan(userId, portfolioId);
    const period = await this.savings.findPeriod(periodId);
    if (!period || period.planId !== portfolioId) throw new NotFoundException('Período não encontrado');
    // Numa conta com confirmação, um juro volta a ficar proposto (não se grava sozinho)
    const status = plan.confirmPayments && period.kind === 'interest' ? 'proposed' : 'auto';
    await this.serialize(portfolioId, () => this.savings.resetPeriod(periodId, status));
    await this.sync(portfolioId);
    return this.find(userId, portfolioId);
  }

  /**
   * O que se recebeu num pagamento de juros: o bruto, a retenção e as despesas. Grava as linhas do período (e, sem
   * capitalização, o líquido a sair como as regras mandam) e o período fica `confirmed`.
   */
  async confirmPeriod(userId: string, portfolioId: string, periodId: string, dto: ConfirmSavingsPeriodDto) {
    const plan = await this.ownPlan(userId, portfolioId);
    const period = await this.savings.findPeriod(periodId);
    if (!period || period.planId !== portfolioId) throw new NotFoundException('Período não encontrado');
    if (period.kind !== 'interest') throw new BadRequestException('Só se confirmam pagamentos de juros');
    const today = isoDay(new Date());
    const fee = dto.fee ?? 0;
    if (round2(dto.tax + fee) > dto.gross) throw new BadRequestException('A retenção e as despesas passam o que se recebeu');
    const date = dto.date ? dto.date.slice(0, 10) : isoDay(period.date);
    if (date > today) throw new BadRequestException('O dia do recebimento não pode ser à frente de hoje');
    if (date < isoDay(period.startDate ?? period.date)) throw new BadRequestException('O dia do recebimento é antes do período');

    await this.serialize(portfolioId, async () => {
      const cash = await this.portfolios.ensureCashAsset(plan.currency);
      const [moves, periods] = await Promise.all([this.savings.findMoves(portfolioId, plan.currencyId), this.savings.findPeriods(portfolioId)]);
      const event = planSchedule(plan, moves, periods, today).events.find((e) => e.key === period.key);
      if (!event) throw new BadRequestException('Este pagamento já não existe nas regras da conta');
      const rows = confirmedInterestRows(plan, { ...event, date }, { gross: dto.gross, tax: dto.tax, fee }, cash.id);
      await this.savings.confirmPeriod(periodId, rows);
    });
    await this.sync(portfolioId);
    return this.find(userId, portfolioId);
  }

  async syncNow(userId: string, portfolioId: string) {
    await this.ownPlan(userId, portfolioId);
    await this.sync(portfolioId);
    return this.find(userId, portfolioId);
  }

  /** Põe uma conta em dia até hoje; o erro fica no plano. */
  sync(portfolioId: string) {
    return this.serialize(portfolioId, async () => {
      const plan = await this.savings.findPlan(portfolioId);
      if (!plan) return null;
      try {
        const cash = await this.portfolios.ensureCashAsset(plan.currency);
        return await syncSavingsPlan(plan, cash.id, this.savings);
      } catch (error) {
        await this.savings.markError(portfolioId, (error as Error).message).catch(() => undefined);
        throw error;
      }
    });
  }

  /** Depois de mexer no dinheiro de portefólios: os que são contas poupança põem-se em dia (o saldo mudou). */
  async afterCashChange(portfolioIds: string[]) {
    for (const id of new Set(portfolioIds))
      await this.sync(id).catch((error: Error) => this.logger.warn(`Conta poupança ${id}: ${error.message}`));
  }

  updateTransaction(userId: string, transactionId: string, dto: UpdateCashTransactionDto) {
    return updateCashTransaction(userId, transactionId, dto, this.portfolios, this.savings);
  }

  deleteTransaction(userId: string, transactionId: string) {
    return deleteCashTransaction(userId, transactionId, this.savings);
  }

  private async ownPlan(userId: string, portfolioId: string) {
    const plan = await this.savings.findPlan(portfolioId);
    if (!plan || plan.portfolio.userId !== userId) throw new NotFoundException('Conta poupança não encontrada');
    return plan;
  }

  /** Corre `run` depois das que já estão na fila da mesma conta. */
  private serialize<T>(key: string, run: () => Promise<T>): Promise<T> {
    const next = (this.queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(run);
    this.queues.set(key, next);
    void next
      .catch(() => undefined)
      .then(() => {
        if (this.queues.get(key) === next) this.queues.delete(key);
      });
    return next;
  }
}

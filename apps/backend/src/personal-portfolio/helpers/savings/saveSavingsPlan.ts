import { BadRequestException, NotFoundException } from '@nestjs/common';
import { isoDay } from 'src/utils/dates';
import type { SavingsPlanDto } from '../../dto/personal-savings.dto';
import type { PrismaPersonalPortfolioRepository } from '../../repositories/prisma/prisma-personal-portfolio-repository';
import type {
  PrismaPersonalSavingsRepository,
  SavingsContributionWrite,
  SavingsPlanRecord,
  SavingsPlanWrite,
  SavingsRateWrite,
} from '../../repositories/prisma/prisma-personal-savings-repository';
import { planSchedule } from './planSchedule';
import { planSavingsChanges } from './syncSavingsPlan';

const date = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00.000Z`);
const dateOrNull = (iso: string | null | undefined) => (iso ? date(iso) : null);

/** Vê se as regras fazem sentido e se as contas e os portefólios são da pessoa; devolve o que se grava. */
async function validatePlan(
  userId: string,
  portfolioId: string,
  dto: SavingsPlanDto,
  portfolios: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const currency = await portfolios.findCurrency(dto.currencyId);
  if (!currency) throw new NotFoundException('Moeda não encontrada');
  const accountInCurrency = async (bankAccountId: string | null | undefined) => {
    if (!bankAccountId) return null;
    const account = await portfolios.findUserBankAccount(userId, bankAccountId);
    if (!account) throw new NotFoundException('Conta bancária não encontrada');
    if (account.currencyId !== currency.id) throw new BadRequestException('A conta tem de estar na moeda da conta poupança');
    return account.id;
  };
  const targetPortfolio = async (target: string | undefined, id: string | null | undefined, what: string) => {
    if (target !== 'portfolio') return null;
    if (!id) throw new BadRequestException(`Escolhe o portefólio para onde vão ${what}`);
    if (id === portfolioId) throw new BadRequestException(`${what[0].toUpperCase()}${what.slice(1)} não podem ir para o próprio portefólio`);
    if (!(await savings.findManualPortfolio(userId, id))) throw new NotFoundException('Portefólio de destino não encontrado');
    return id;
  };

  const termLength = dto.termLength ?? null;
  if ((dto.product === 'term' || dto.product === 'term_topup') && !termLength)
    throw new BadRequestException('Um depósito a prazo precisa do prazo');
  const renewal = termLength ? (dto.renewal ?? 'none') : 'none';
  const penalty = termLength ? (dto.penalty ?? 'none') : 'none';
  if ((penalty === 'pct_interest' || penalty === 'lower_rate') && (dto.penaltyValue === null || dto.penaltyValue === undefined))
    throw new BadRequestException('A penalização precisa do valor (a % dos juros ou a taxa mais baixa)');
  const payEvery = dto.payEvery ?? 1;
  if (!termLength && payEvery === 0) throw new BadRequestException('Sem prazo, os juros têm de se pagar de tempos a tempos');
  const generateFrom = dto.generateFrom ?? dto.startDate;
  if (generateFrom.slice(0, 10) < dto.startDate.slice(0, 10))
    throw new BadRequestException('Gravar a partir de um dia antes do início não faz sentido');
  if (dto.minBalance && dto.maxBalance && dto.minBalance > dto.maxBalance)
    throw new BadRequestException('O saldo mínimo é maior do que o máximo');
  if (dto.topUpMin && dto.topUpMax && dto.topUpMin > dto.topUpMax)
    throw new BadRequestException('O reforço mínimo é maior do que o máximo');

  const fromDates = new Set<string>();
  const rates: SavingsRateWrite[] = dto.rates.map((rate) => {
    const from = rate.fromDate.slice(0, 10);
    if (fromDates.has(from)) throw new BadRequestException(`Há duas taxas a começar a ${from}`);
    fromDates.add(from);
    const tiers = rate.kind === 'fixed' && rate.tiers?.length ? rate.tiers.map((t) => ({ upTo: t.upTo ?? null, ratePct: t.ratePct })) : null;
    if (tiers && tiers.filter((t) => t.upTo === null).length > 1) throw new BadRequestException('Só o último escalão fica sem teto');
    return {
      fromDate: date(from),
      kind: rate.kind,
      ratePct: rate.ratePct,
      spreadPct: rate.kind === 'variable' ? (rate.spreadPct ?? 0) : 0,
      indexTenor: rate.kind === 'variable' ? (rate.indexTenor ?? null) : null,
      reviewEveryMonths: rate.reviewEveryMonths ?? null,
      tiers: tiers ?? undefined,
      tierMode: rate.tierMode ?? 'marginal',
    };
  });

  const known = await savings.findContributionIds(portfolioId);
  const contributions: SavingsContributionWrite[] = [];
  for (const c of dto.contributions ?? []) {
    if (c.id && !known.has(c.id)) throw new NotFoundException('Reforço programado não encontrado');
    if (c.toDate && c.toDate.slice(0, 10) < c.fromDate.slice(0, 10)) throw new BadRequestException('Um reforço acaba antes de começar');
    contributions.push({
      id: c.id,
      amount: c.amount,
      everyMonths: c.everyMonths,
      day: c.day,
      fromDate: date(c.fromDate),
      toDate: dateOrNull(c.toDate),
      bankAccountId: await accountInCurrency(c.bankAccountId),
      active: c.active ?? true,
    });
  }
  if (contributions.length && dto.topUps === 'none') throw new BadRequestException('Esta conta não aceita reforços');

  const capitalize = dto.capitalize ?? true;
  const plan: SavingsPlanWrite = {
    product: dto.product,
    currencyId: currency.id,
    bankAccountId: await accountInCurrency(dto.bankAccountId),
    startDate: date(dto.startDate),
    termLength,
    termUnit: dto.termUnit ?? 'months',
    renewal,
    maxRenewals: renewal === 'same_term' ? (dto.maxRenewals ?? null) : null,
    maturityTarget: termLength ? (dto.maturityTarget ?? 'stay') : 'stay',
    maturityPortfolioId: termLength ? await targetPortfolio(dto.maturityTarget, dto.maturityPortfolioId, 'o dinheiro no fim do prazo') : null,
    minOpening: dto.minOpening ?? null,
    minBalance: dto.minBalance ?? null,
    maxBalance: dto.maxBalance ?? null,
    topUps: dto.topUps ?? 'free',
    topUpMin: dto.topUps === 'limited' ? (dto.topUpMin ?? null) : null,
    topUpMax: dto.topUps === 'limited' ? (dto.topUpMax ?? null) : null,
    topUpTotalMax: dto.topUps === 'limited' ? (dto.topUpTotalMax ?? null) : null,
    topUpUntil: dto.topUps === 'limited' ? dateOrNull(dto.topUpUntil) : null,
    withdrawals: dto.withdrawals ?? 'free',
    penalty,
    penaltyValue: penalty === 'pct_interest' || penalty === 'lower_rate' ? (dto.penaltyValue ?? null) : null,
    payEvery,
    payUnit: dto.payUnit ?? 'months',
    payDay: (dto.payUnit ?? 'months') === 'months' && payEvery > 0 ? (dto.payDay ?? null) : null,
    capitalize,
    capitalizeFrom: capitalize ? dateOrNull(dto.capitalizeFrom) : null,
    payoutTarget: dto.payoutTarget ?? 'out',
    payoutPortfolioId: capitalize && !dto.capitalizeFrom ? null : await targetPortfolio(dto.payoutTarget, dto.payoutPortfolioId, 'os juros'),
    dayCount: dto.dayCount ?? 'act_360',
    taxPct: dto.taxPct ?? 28,
    confirmPayments: dto.confirmPayments ?? false,
    generateFrom: date(generateFrom),
  };
  return { plan, rates, contributions, currency };
}

/** O plano novo com a forma do que se lê da base (para o motor correr antes de gravar). */
function draftRecord(portfolioId: string, input: Awaited<ReturnType<typeof validatePlan>>, portfolio: SavingsPlanRecord['portfolio']) {
  const { plan, rates, contributions, currency } = input;
  return {
    ...plan,
    portfolioId,
    syncedAt: null,
    lastError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    currency,
    portfolio,
    rates: rates.map((rate, i) => ({ ...rate, id: `rate-${i}`, planId: portfolioId, tiers: rate.tiers ?? null, createdAt: new Date() })),
    contributions: contributions.map((c, i) => ({ ...c, id: c.id ?? `new-${i}`, planId: portfolioId, createdAt: new Date() })),
  } as unknown as SavingsPlanRecord;
}

/**
 * Cria ou substitui as regras de uma conta poupança num portefólio manual. Com `dryRun` não grava: diz o que mudava
 * nos períodos já gravados (o calculado antes e depois; os corrigidos à mão só no calculado) e o resumo novo.
 */
export async function saveSavingsPlan(
  userId: string,
  portfolioId: string,
  dto: SavingsPlanDto,
  dryRun: boolean,
  portfolios: PrismaPersonalPortfolioRepository,
  savings: PrismaPersonalSavingsRepository,
) {
  const portfolio = await portfolios.findPortfolio(userId, portfolioId);
  if (!portfolio) throw new NotFoundException('Portefólio não encontrado');
  if (portfolio.source === 'api') throw new BadRequestException('Este portefólio vem de uma corretora e é só de leitura');

  const input = await validatePlan(userId, portfolioId, dto, portfolios, savings);
  if (!dryRun) {
    await savings.savePlan(portfolioId, input.plan, input.rates, input.contributions);
    return { saved: true };
  }

  const draft = draftRecord(portfolioId, input, { id: portfolio.id, name: portfolio.name, userId, source: portfolio.source });
  const [moves, periods] = await Promise.all([savings.findMoves(portfolioId, input.currency.id), savings.findPeriods(portfolioId)]);
  const today = isoDay(new Date());
  const schedule = planSchedule(draft, moves, periods, today);
  const { writes, removeIds } = planSavingsChanges(draft, schedule.events, periods, 'dry-run');
  const byKey = new Map(periods.map((period) => [period.key, period]));
  const amounts = (gross: unknown, tax: unknown) => ({ gross: Number(gross), tax: Number(tax) });
  const changes = [
    ...writes
      .map((write) => {
        const stored = byKey.get(write.key);
        return {
          key: write.key,
          kind: write.kind,
          date: isoDay(write.date),
          status: stored ? stored.status : 'new',
          before: stored ? amounts(stored.computedGross, stored.computedTax) : null,
          after: { gross: write.computedGross, tax: write.computedTax },
        };
      })
      .filter((change) => !change.before || change.before.gross !== change.after.gross || change.before.tax !== change.after.tax),
    ...periods
      .filter((period) => removeIds.includes(period.id))
      .map((period) => ({
        key: period.key,
        kind: period.kind,
        date: isoDay(period.date),
        status: period.status,
        before: amounts(period.computedGross, period.computedTax),
        after: null,
      })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const { events, ...summary } = schedule;
  return { saved: false, changes, summary, upcoming: events.filter((e) => e.future).slice(0, 12) };
}

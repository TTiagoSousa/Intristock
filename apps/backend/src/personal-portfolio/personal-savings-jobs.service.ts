import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { startScheduledJob } from 'src/common/scheduledJob';
import { NotificationService } from 'src/notification/notification.service';
import { isoDay } from 'src/utils/dates';
import { PersonalSavingsService } from './personal-savings.service';
import { PrismaPersonalSavingsRepository, type SavingsPlanRecord } from './repositories/prisma/prisma-personal-savings-repository';
import { toSavingsTerms } from './helpers/savings/planSchedule';
import { addMonthsIso, termAt } from './helpers/savings/savingsSchedule';

// Os juros entram no dia: de 6 em 6 horas chega (abrir a conta também a põe em dia)
const EVERY_MS = 6 * 60 * 60 * 1000;
const STAGGER_MS = 4 * 60 * 1000;
// O aviso do fim do prazo, uns dias antes
const MATURITY_NOTICE_DAYS = 7;

/**
 * As contas poupança em fundo: põe cada uma em dia (os juros, os reforços programados e o fim do prazo até hoje) e
 * avisa quem a tem quando chega a hora de rever uma taxa variável (escrever o valor novo do indexante) e uns dias
 * antes do fim de um prazo que não renova. Cada aviso uma vez (pela chave). Uma conta que falhe não para as outras.
 */
@Injectable()
export class PersonalSavingsJobsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PersonalSavingsJobsService.name);
  private stop?: () => void;

  constructor(
    private readonly savings: PersonalSavingsService,
    private readonly repository: PrismaPersonalSavingsRepository,
    private readonly notifications: NotificationService,
    private readonly settings: AppSettingService,
  ) {}

  onApplicationBootstrap() {
    this.stop = startScheduledJob({
      name: 'personal-savings.background',
      everyMs: EVERY_MS,
      staggerMs: STAGGER_MS,
      store: this.settings,
      run: () => this.run(),
      logger: this.logger,
    });
  }

  onModuleDestroy() {
    this.stop?.();
  }

  async run(today = isoDay(new Date())) {
    const plans = await this.repository.findPlans();
    for (const plan of plans)
      await this.savings.sync(plan.portfolioId).catch((error: Error) => this.logger.warn(`Conta poupança ${plan.portfolioId}: ${error.message}`));
    await this.notifyRateReviews(plans, today);
    await this.notifyMaturities(plans, today);
  }

  async notifyRateReviews(plans: SavingsPlanRecord[], today: string) {
    const due = plans.flatMap((plan) => {
      const current = plan.rates.filter((rate) => isoDay(rate.fromDate) <= today).pop();
      if (!current?.reviewEveryMonths) return [];
      const fromDate = isoDay(current.fromDate);
      const reviewDate = addMonthsIso(fromDate, current.reviewEveryMonths);
      return reviewDate <= today ? [{ plan, key: `${plan.portfolioId}:${fromDate}:review`, fromDate, reviewDate }] : [];
    });
    const sent = await this.repository.findSentNotificationKeys('savings_rate_review', due.map((d) => d.key));
    for (const item of due.filter((d) => !sent.has(d.key)))
      await this.notifications.send(
        [item.plan.portfolio.userId],
        'savings_rate_review',
        { key: item.key, portfolioId: item.plan.portfolioId, portfolioName: item.plan.portfolio.name, fromDate: item.fromDate, reviewDate: item.reviewDate },
        `/Portefolio/p/${item.plan.portfolioId}`,
      );
  }

  async notifyMaturities(plans: SavingsPlanRecord[], today: string) {
    const limit = isoDay(new Date(Date.parse(`${today}T00:00:00Z`) + MATURITY_NOTICE_DAYS * 86_400_000));
    const due = plans.flatMap((plan) => {
      const terms = toSavingsTerms(plan);
      const term = termAt(terms, today);
      if (!term || term.end < today || term.end > limit) return [];
      const last = terms.renewal === 'none' || (terms.maxRenewals !== null && term.renewals >= terms.maxRenewals);
      return last ? [{ plan, key: `${plan.portfolioId}:${term.end}`, termEnd: term.end }] : [];
    });
    const sent = await this.repository.findSentNotificationKeys('savings_maturity', due.map((d) => d.key));
    for (const item of due.filter((d) => !sent.has(d.key)))
      await this.notifications.send(
        [item.plan.portfolio.userId],
        'savings_maturity',
        { key: item.key, portfolioId: item.plan.portfolioId, portfolioName: item.plan.portfolio.name, termEnd: item.termEnd },
        `/Portefolio/p/${item.plan.portfolioId}`,
      );
  }
}

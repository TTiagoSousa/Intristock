import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { AppSettingService } from 'src/app-setting/app-setting.service';
import { startScheduledJob } from 'src/common/scheduledJob';
import { PrismaWorkflowRepository } from '../repositories/prisma/prisma-workflow-repository';
import { deleteOldWorkflowRuns } from '../helpers/deleteOldWorkflowRuns';

// Uma vez por dia
const EVERY_MS = 24 * 60 * 60 * 1000;
// A primeira volta depois do arranque (a limpeza geral é aos 4 min)
const STAGGER_MS = 330_000;

/**
 * A limpeza diária das execuções dos workflows: as acabadas há mais dias do que cada
 * workflow guarda (`settings.retentionDays`, por omissão 30). A hora da última volta
 * fica no AppSetting (`jobs.workflows.retention.lastRunAt`).
 */
@Injectable()
export class WorkflowRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowRetentionService.name);
  private stop?: () => void;

  constructor(
    private readonly repository: PrismaWorkflowRepository,
    private readonly settings: AppSettingService,
  ) {}

  onModuleInit() {
    this.stop = startScheduledJob({
      name: 'workflows.retention',
      everyMs: EVERY_MS,
      staggerMs: STAGGER_MS,
      store: this.settings,
      run: async () => {
        const deleted = await deleteOldWorkflowRuns(this.repository);
        if (deleted)
          this.logger.log(`Limpeza: ${deleted} execuções de workflows`);
      },
      logger: this.logger,
    });
  }

  onModuleDestroy() {
    this.stop?.();
  }
}

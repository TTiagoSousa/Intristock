import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { SoftwareModule } from 'src/software/software.module';
import { CompanyProjectModule } from 'src/company-project/company-project.module';
import { AppSettingModule } from 'src/app-setting/app-setting.module';
import { NotificationModule } from 'src/notification/notification.module';
import { CompanyPaymentModule } from 'src/company-payment/company-payment.module';
import { CompanyInvoiceModule } from 'src/company-invoice/company-invoice.module';
import { CompanyStockModule } from 'src/company-stock/company-stock.module';
import { TimeTrackingModule } from 'src/time-tracking/time-tracking.module';
import { CompanyMemberModule } from 'src/company-member/company-member.module';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { WorkflowController } from './workflow.controller';
import { WorkflowService } from './workflow.service';
import { PrismaWorkflowRepository } from './repositories/prisma/prisma-workflow-repository';
import { WorkflowRunnerService } from './engine/workflow-runner.service';
import { WorkflowPollerService } from './engine/workflow-poller.service';
import { WorkflowRetentionService } from './engine/workflow-retention.service';
import { WorkflowSchedulerService } from './engine/workflow-scheduler.service';
import { WorkflowNodeDepsService } from './engine/workflow-node-deps.service';

/**
 * Os workflows da empresa (módulo `workflows`): o desenho, os membros, as versões, a
 * fila das execuções (`WorkflowRunnerService`), as voltas do GitHub
 * (`WorkflowPollerService`, pelo `GithubService` do software), os gatilhos com horário e
 * das colunas (`WorkflowSchedulerService`) e a limpeza diária. Os passos usam os serviços
 * dos outros módulos (`WorkflowNodeDepsService`): as tarefas dos projetos, os avisos, os
 * pagamentos, as faturas, o stock, o banco de horas, os salários, o GitHub e a IA.
 */
@Module({
  imports: [
    CompanyModule,
    SoftwareModule,
    CompanyProjectModule,
    AppSettingModule,
    NotificationModule,
    CompanyPaymentModule,
    CompanyInvoiceModule,
    CompanyStockModule,
    TimeTrackingModule,
    CompanyMemberModule,
  ],
  controllers: [WorkflowController],
  providers: [
    WorkflowService,
    WorkflowRunnerService,
    WorkflowPollerService,
    WorkflowRetentionService,
    WorkflowSchedulerService,
    WorkflowNodeDepsService,
    { provide: PrismaWorkflowRepository, useClass: PrismaWorkflowRepository },
    // Para ver o papel de quem liga num projeto (o `assertProjectAccess` dos projetos)
    {
      provide: PrismaCompanyProjectRepository,
      useClass: PrismaCompanyProjectRepository,
    },
  ],
})
export class WorkflowModule {}

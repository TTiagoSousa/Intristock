import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { SoftwareModule } from 'src/software/software.module';
import { CompanyProjectModule } from 'src/company-project/company-project.module';
import { AppSettingModule } from 'src/app-setting/app-setting.module';
import { PrismaCompanyProjectRepository } from 'src/company-project/repositories/prisma/prisma-company-project-repository';
import { WorkflowController } from './workflow.controller';
import { WorkflowService } from './workflow.service';
import { PrismaWorkflowRepository } from './repositories/prisma/prisma-workflow-repository';
import { WorkflowRunnerService } from './engine/workflow-runner.service';
import { WorkflowPollerService } from './engine/workflow-poller.service';
import { WorkflowRetentionService } from './engine/workflow-retention.service';

/**
 * Os workflows da empresa (módulo `workflows`): o desenho, os membros, as versões, a
 * fila das execuções (`WorkflowRunnerService`), as voltas do GitHub
 * (`WorkflowPollerService`, pelo `GithubService` do software) e a limpeza diária. As
 * ações dos projetos vão pelo `ProjectTaskService`.
 */
@Module({
  imports: [
    CompanyModule,
    SoftwareModule,
    CompanyProjectModule,
    AppSettingModule,
  ],
  controllers: [WorkflowController],
  providers: [
    WorkflowService,
    WorkflowRunnerService,
    WorkflowPollerService,
    WorkflowRetentionService,
    { provide: PrismaWorkflowRepository, useClass: PrismaWorkflowRepository },
    // Para ver o papel de quem liga num projeto (o `assertProjectAccess` dos projetos)
    {
      provide: PrismaCompanyProjectRepository,
      useClass: PrismaCompanyProjectRepository,
    },
  ],
})
export class WorkflowModule {}

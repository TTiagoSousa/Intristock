import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { CompanyProjectController } from './company-project.controller';
import { ProjectTaskController } from './project-task.controller';
import { ProjectPinsController } from './project-pins.controller';
import { CompanyProjectService } from './company-project.service';
import { ProjectTaskService } from './project-task.service';
import { PrismaCompanyProjectRepository } from './repositories/prisma/prisma-company-project-repository';
import { PrismaProjectTaskRepository } from './repositories/prisma/prisma-project-task-repository';

/**
 * Os projetos da empresa (módulo `projects`): o quadro à MyHomeLab. Exporta o
 * `ProjectTaskService` para os workflows e o GitHub criarem e moverem tarefas.
 */
@Module({
  imports: [CompanyModule],
  controllers: [
    ProjectPinsController,
    CompanyProjectController,
    ProjectTaskController,
  ],
  providers: [
    CompanyProjectService,
    ProjectTaskService,
    {
      provide: PrismaCompanyProjectRepository,
      useClass: PrismaCompanyProjectRepository,
    },
    {
      provide: PrismaProjectTaskRepository,
      useClass: PrismaProjectTaskRepository,
    },
  ],
  exports: [ProjectTaskService],
})
export class CompanyProjectModule {}

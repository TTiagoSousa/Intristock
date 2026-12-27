import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { SoftwareController } from './software.controller';
import { GithubController } from './github.controller';
import { SoftwareCompanyController } from './software-company.controller';
import { SoftwareService } from './software.service';
import { GithubService } from './github.service';
import { GithubIssueSyncService } from './github-issue-sync.service';
import { PrismaSoftwareRepository } from './repositories/prisma/prisma-software-repository';
import { PrismaGithubConnectionRepository } from './repositories/prisma/prisma-github-connection-repository';

@Module({
  imports: [CompanyModule],
  controllers: [
    SoftwareController,
    SoftwareCompanyController,
    GithubController,
  ],
  providers: [
    SoftwareService,
    GithubService,
    GithubIssueSyncService,
    { provide: PrismaSoftwareRepository, useClass: PrismaSoftwareRepository },
    {
      provide: PrismaGithubConnectionRepository,
      useClass: PrismaGithubConnectionRepository,
    },
  ],
  // Os workflows leem as issues e os PRs novos pelo GithubService
  exports: [GithubService],
})
export class SoftwareModule {}

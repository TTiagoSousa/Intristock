import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { CurrencyModule } from 'src/currency/currency.module';
import { CompanyGroupController } from './company-group.controller';
import { CompanyGroupService } from './company-group.service';
import { PrismaCompanyGroupRepository } from './repositories/prisma/prisma-company-group-repository';

// Os grupos de empresas: a empresa-mãe (`Company.parentId`) e as contas consolidadas
@Module({
  imports: [CompanyModule, CurrencyModule],
  controllers: [CompanyGroupController],
  providers: [CompanyGroupService, PrismaCompanyGroupRepository],
})
export class CompanyGroupModule {}

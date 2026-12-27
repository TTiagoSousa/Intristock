import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { CompanyBudgetController } from './company-budget.controller';
import { CompanyBudgetService } from './company-budget.service';
import { PrismaCompanyBudgetRepository } from './repositories/prisma/prisma-company-budget-repository';

@Module({
  imports: [CompanyModule],
  controllers: [CompanyBudgetController],
  providers: [CompanyBudgetService, PrismaCompanyBudgetRepository],
})
export class CompanyBudgetModule {}

import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyBudgetRepository } from './repositories/prisma/prisma-company-budget-repository';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { findBudgets } from './helpers/findBudgets';
import { saveBudget } from './helpers/saveBudget';
import { deleteBudget } from './helpers/deleteBudget';

@Injectable()
export class CompanyBudgetService {
  constructor(
    private readonly repository: PrismaCompanyBudgetRepository,
    private readonly companyRepository: PrismaCompanyRepository,
  ) {}

  findAll(userId: string, companyId: string) {
    return findBudgets(
      userId,
      companyId,
      this.repository,
      this.companyRepository,
    );
  }

  create(userId: string, companyId: string, dto: CreateBudgetDto) {
    return saveBudget(
      userId,
      companyId,
      null,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  update(
    userId: string,
    companyId: string,
    budgetId: string,
    dto: UpdateBudgetDto,
  ) {
    return saveBudget(
      userId,
      companyId,
      budgetId,
      dto,
      this.repository,
      this.companyRepository,
    );
  }

  remove(userId: string, companyId: string, budgetId: string) {
    return deleteBudget(
      userId,
      companyId,
      budgetId,
      this.repository,
      this.companyRepository,
    );
  }
}

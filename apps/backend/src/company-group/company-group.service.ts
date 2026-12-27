import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { CurrencyService } from 'src/currency/currency.service';
import { PrismaCompanyGroupRepository } from './repositories/prisma/prisma-company-group-repository';
import { setCompanyParent } from './helpers/setCompanyParent';
import { summarizeCompanyGroup } from './helpers/summarizeCompanyGroup';
import { CompanyGroupQueryDto } from './dto/company-group-query.dto';

@Injectable()
export class CompanyGroupService {
  constructor(
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly groupRepository: PrismaCompanyGroupRepository,
    private readonly currency: CurrencyService,
  ) {}

  setParent(userId: string, companyId: string, parentId: string | null) {
    return setCompanyParent(
      userId,
      companyId,
      parentId,
      this.companyRepository,
      this.groupRepository,
    );
  }

  summary(userId: string, companyId: string, query: CompanyGroupQueryDto) {
    return summarizeCompanyGroup(
      userId,
      companyId,
      query,
      this.companyRepository,
      this.groupRepository,
      (target, needs) => this.currency.converter(target, needs),
    );
  }
}

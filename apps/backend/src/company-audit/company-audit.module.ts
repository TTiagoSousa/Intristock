import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { CompanyAuditController } from './company-audit.controller';
import { CompanyAuditService } from './company-audit.service';
import { PrismaCompanyAuditRepository } from './repositories/prisma/prisma-company-audit-repository';

@Module({
  imports: [CompanyModule],
  controllers: [CompanyAuditController],
  providers: [CompanyAuditService, PrismaCompanyAuditRepository],
})
export class CompanyAuditModule {}

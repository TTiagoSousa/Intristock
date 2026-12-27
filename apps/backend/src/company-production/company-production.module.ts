import { Module } from '@nestjs/common';
import { CompanyProductionController } from './company-production.controller';
import { CompanyProductionService } from './company-production.service';
import { PrismaCompanyProductionRepository } from './repositories/prisma/prisma-company-production-repository';
import { CompanyModule as CompanyDomainModule } from 'src/company/company.module';
import { CompanyItemModule } from 'src/company-item/company-item.module';
import { CompanyAssetModule } from 'src/company-asset/company-asset.module';

@Module({
  imports: [CompanyDomainModule, CompanyItemModule, CompanyAssetModule],
  controllers: [CompanyProductionController],
  providers: [CompanyProductionService, PrismaCompanyProductionRepository],
})
export class CompanyProductionModule {}

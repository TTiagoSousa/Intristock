import { Module } from '@nestjs/common';
import { CompanyAssetService } from './company-asset.service';
import { CompanyAssetController } from './company-asset.controller';
import { CompanyAssetUsageController } from './company-asset-usage.controller';
import { CompanyAssetUsageService } from './company-asset-usage.service';
import { PrismaCompanyAssetUsageRepository } from './repositories/prisma/prisma-company-asset-usage-repository';
import { PrismaCompanyAssetRepository } from './repositories/prisma/prisma-company-asset-repository';
import { CompanyModule as CompanyDomainModule } from 'src/company/company.module';
import { CurrencyModule } from 'src/currency/currency.module';
import { CompanyItemModule } from 'src/company-item/company-item.module';

@Module({
  imports: [CompanyDomainModule, CurrencyModule, CompanyItemModule],
  controllers: [CompanyAssetController, CompanyAssetUsageController],
  providers: [
    CompanyAssetService,
    CompanyAssetUsageService,
    PrismaCompanyAssetUsageRepository,
    {
      provide: PrismaCompanyAssetRepository,
      useClass: PrismaCompanyAssetRepository,
    },
  ],
  exports: [PrismaCompanyAssetRepository, PrismaCompanyAssetUsageRepository],
})
export class CompanyAssetModule {}

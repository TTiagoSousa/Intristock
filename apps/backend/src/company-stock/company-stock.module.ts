import { Module } from '@nestjs/common';
import { CompanyStockService } from './company-stock.service';
import { CompanyStockController } from './company-stock.controller';
import { PrismaCompanyStockRepository } from './repositories/prisma/prisma-company-stock-repository';
import { CompanyModule as CompanyDomainModule } from 'src/company/company.module';
import { CompanyItemModule } from 'src/company-item/company-item.module';

@Module({
  imports: [CompanyDomainModule, CompanyItemModule],
  controllers: [CompanyStockController],
  providers: [
    CompanyStockService,
    {
      provide: PrismaCompanyStockRepository,
      useClass: PrismaCompanyStockRepository,
    },
  ],
  // O passo «Saldo do stock» dos workflows lê pelo serviço (com as permissões de quem o guardou)
  exports: [PrismaCompanyStockRepository, CompanyStockService],
})
export class CompanyStockModule {}

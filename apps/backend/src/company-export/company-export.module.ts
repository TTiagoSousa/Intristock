import { Module } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanyStockRepository } from 'src/company-stock/repositories/prisma/prisma-company-stock-repository';
import { PrismaTimeTrackingRepository } from 'src/time-tracking/repositories/prisma/prisma-time-tracking-repository';
import { CompanyExportController } from './company-export.controller';
import { CompanyExportService } from './company-export.service';
import { PrismaCompanyExportRepository } from './repositories/prisma-company-export-repository';

/**
 * As exportações em CSV. Sem importar os módulos das listas de propósito: os repositórios só
 * precisam do `PrismaService` (global), e assim este módulo regista as rotas antes dos outros
 * (ver `app.module`) — o `GET suppliers/:slug` apanhava o `suppliers/export.csv`.
 */
@Module({
  controllers: [CompanyExportController],
  providers: [
    CompanyExportService,
    PrismaCompanyExportRepository,
    PrismaCompanyRepository,
    PrismaCompanyStockRepository,
    PrismaTimeTrackingRepository,
  ],
})
export class CompanyExportModule {}

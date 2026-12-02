import { Module } from '@nestjs/common';
import { CurrencyModule } from 'src/currency/currency.module';
import { MarketDataModule } from 'src/market-data/market-data.module';
import { ApiKeyModule } from 'src/api-key/api-key.module';
import { AppSettingModule } from 'src/app-setting/app-setting.module';
import { NotificationModule } from 'src/notification/notification.module';
import { PersonalPortfolioController } from './personal-portfolio.controller';
import { PersonalPortfolioService } from './personal-portfolio.service';
import { BrokerSyncService } from './broker-sync.service';
import { GoodsController } from './goods.controller';
import { GoodsService } from './goods.service';
import { GoodsValuationService } from './goods-valuation.service';
import { PrismaPersonalPortfolioRepository } from './repositories/prisma/prisma-personal-portfolio-repository';
import { PersonalSavingsController } from './personal-savings.controller';
import { PersonalSavingsService } from './personal-savings.service';
import { PersonalSavingsJobsService } from './personal-savings-jobs.service';
import { PrismaPersonalSavingsRepository } from './repositories/prisma/prisma-personal-savings-repository';
import { PrismaBrokerAllocationRepository } from './repositories/prisma/prisma-broker-allocation-repository';

@Module({
  // O resumo converte pela cotação do dia; as ações (ativos, mercados, preços) vêm do market-data;
  // os preços das motas, das chaves da SerpApi (api-key); as contas poupança avisam (notification) e guardam a
  // última volta da tarefa (app-setting)
  imports: [CurrencyModule, MarketDataModule, ApiKeyModule, NotificationModule, AppSettingModule],
  // Os bens e as contas poupança primeiro: `goods/...` e `savings/...` não podem cair no `:portfolioId/...`
  controllers: [GoodsController, PersonalSavingsController, PersonalPortfolioController],
  providers: [
    PersonalPortfolioService,
    BrokerSyncService,
    GoodsService,
    GoodsValuationService,
    PersonalSavingsService,
    PersonalSavingsJobsService,
    PrismaPersonalSavingsRepository,
    PrismaBrokerAllocationRepository,
    {
      provide: PrismaPersonalPortfolioRepository,
      useClass: PrismaPersonalPortfolioRepository,
    },
  ],
})
export class PersonalPortfolioModule {}

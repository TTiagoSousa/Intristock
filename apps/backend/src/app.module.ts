import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { CompanyExportModule } from './company-export/company-export.module';
import { DEFAULT_THROTTLE, THROTTLE_MESSAGE } from './common/throttle/throttle.constants';
import { UserModule } from './user/user.module';
import { AuthUserModule } from './auth-user/auth-user.module';
import { CalculatorModule } from './calculator-catalog/calculator.module';
import { CalculatorsModule } from './calculators/calculators.module';
import { CurrencyModule } from './currency/currency.module';
import { CountryModule } from './country/country.module';
import { CompanyModule } from './company/company.module';
import { BankAccountModule } from './bank-account/bank-account.module';
import { PlatformModule } from './platform/platform.module';
import { TaxModule } from './tax/tax.module';
import { CompanySupplierModule } from './company-supplier/company-supplier.module';
import { CompanySupplierGroupModule } from './company-supplier-group/company-supplier-group.module';
import { CompanyPaymentModule } from './company-payment/company-payment.module';
import { SystemModuleModule } from './module/module.module';
import { CompanyAccessModule } from './company-access/company-access.module';
import { CompanyMemberModule } from './company-member/company-member.module';
import { PersonalIncomeModule } from './personal-income/personal-income.module';
import { PersonalExpenseModule } from './personal-expense/personal-expense.module';
import { PersonalDebtModule } from './personal-debt/personal-debt.module';
import { PersonalPortfolioModule } from './personal-portfolio/personal-portfolio.module';
import { CompanyModuleModule } from './company-module/company-module.module';
import { CompanyItemModule } from './company-item/company-item.module';
import { CompanyAssetModule } from './company-asset/company-asset.module';
import { CompanyStockModule } from './company-stock/company-stock.module';
import { CompanyProductionModule } from './company-production/company-production.module';
import { CompanyPaymentDocumentModule } from './company-payment-document/company-payment-document.module';
import { CompanyDocumentModule } from './company-document/company-document.module';
import { CompanyAuditModule } from './company-audit/company-audit.module';
import { CompanyInvoiceModule } from './company-invoice/company-invoice.module';
import { CompanyRecurringPaymentModule } from './company-recurring-payment/company-recurring-payment.module';
import { CompanyBudgetModule } from './company-budget/company-budget.module';
import { AppSettingModule } from './app-setting/app-setting.module';
import { ApiKeyModule } from './api-key/api-key.module';
import { CatalogSeedModule } from './catalog-seed/catalog-seed.module';
import { SystemModule } from './system/system.module';
import { MarketDataModule } from './market-data/market-data.module';
import { SimulationModule } from './simulation/simulation.module';
import { LiveTestModule } from './live-test/live-test.module';
import { NotificationModule } from './notification/notification.module';
import { TimeTrackingModule } from './time-tracking/time-tracking.module';
import { GoogleModule } from './google/google.module';
import { SoftwareModule } from './software/software.module';
import { CompanyInvitationModule } from './company-invitation/company-invitation.module';
import { RetentionModule } from './retention/retention.module';
import { WorldEventsModule } from './world-events/world-events.module';
import { MilitaryBasesModule } from './military-bases/military-bases.module';
import { SubmarineCablesModule } from './submarine-cables/submarine-cables.module';
import { SanctionsModule } from './sanctions/sanctions.module';
import { FiresModule } from './fires/fires.module';
import { CyberThreatsModule } from './cyber-threats/cyber-threats.module';
import { CompanyProjectModule } from './company-project/company-project.module';
import { WorkflowModule } from './workflow/workflow.module';
import { CompanyGroupModule } from './company-group/company-group.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [`.env.${process.env.NODE_ENV}`, '.env'],
    }),
    // Sem guard global: só contam as rotas com o LoginThrottlerGuard ou o
    // UserThrottlerGuard (common/throttle)
    ThrottlerModule.forRoot({ throttlers: [DEFAULT_THROTTLE], errorMessage: THROTTLE_MESSAGE }),
    PrismaModule,
    // As exportações em CSV antes das listas: o `GET suppliers/:slug` apanhava o `suppliers/export.csv`
    CompanyExportModule,
    UserModule,
    AuthUserModule,
    CalculatorModule,
    CalculatorsModule,
    CurrencyModule,
    CountryModule,
    CompanyModule,
    BankAccountModule,
    PlatformModule,
    TaxModule,
    CompanySupplierModule,
    CompanySupplierGroupModule,
    CompanyPaymentModule,
    SystemModuleModule,
    CompanyModuleModule,
    CompanyAccessModule,
    CompanyMemberModule,
    PersonalIncomeModule,
    PersonalExpenseModule,
    PersonalDebtModule,
    PersonalPortfolioModule,
    CompanyItemModule,
    CompanyAssetModule,
    CompanyStockModule,
    CompanyProductionModule,
    CompanyPaymentDocumentModule,
    CompanyDocumentModule,
    CompanyAuditModule,
    CompanyInvoiceModule,
    CompanyRecurringPaymentModule,
    CompanyBudgetModule,
    AppSettingModule,
    ApiKeyModule,
    CatalogSeedModule,
    SystemModule,
    MarketDataModule,
    SimulationModule,
    LiveTestModule,
    NotificationModule,
    TimeTrackingModule,
    GoogleModule,
    SoftwareModule,
    CompanyInvitationModule,
    RetentionModule,
    WorldEventsModule,
    MilitaryBasesModule,
    SubmarineCablesModule,
    SanctionsModule,
    FiresModule,
    CyberThreatsModule,
    CompanyProjectModule,
    WorkflowModule,
    CompanyGroupModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

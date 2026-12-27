import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { CompanyRecurringPaymentController } from './company-recurring-payment.controller';
import { CompanyRecurringPaymentService } from './company-recurring-payment.service';
import { PrismaCompanyRecurringPaymentRepository } from './repositories/prisma/prisma-company-recurring-payment-repository';

@Module({
  imports: [CompanyModule],
  controllers: [CompanyRecurringPaymentController],
  providers: [
    CompanyRecurringPaymentService,
    PrismaCompanyRecurringPaymentRepository,
  ],
  // Os pagamentos: o «Registar» confere o período e o gráfico por mês usa a previsão
  exports: [CompanyRecurringPaymentService],
})
export class CompanyRecurringPaymentModule {}

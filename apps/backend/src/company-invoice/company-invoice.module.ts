import { Module } from '@nestjs/common';
import { CompanyModule } from 'src/company/company.module';
import { TaxModule } from 'src/tax/tax.module';
import { CompanyInvoiceController } from './company-invoice.controller';
import { CompanyInvoiceService } from './company-invoice.service';
import { PrismaCompanyInvoiceRepository } from './repositories/prisma/prisma-company-invoice-repository';

@Module({
  // O imposto de cada linha é o do catálogo, calculado como num pagamento
  imports: [CompanyModule, TaxModule],
  controllers: [CompanyInvoiceController],
  providers: [CompanyInvoiceService, PrismaCompanyInvoiceRepository],
  // Os pagamentos liquidam faturas ao gravar («Liquida faturas»)
  exports: [CompanyInvoiceService],
})
export class CompanyInvoiceModule {}

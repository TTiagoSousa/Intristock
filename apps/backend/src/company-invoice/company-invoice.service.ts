import { Injectable } from '@nestjs/common';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTaxRepository } from 'src/tax/repositories/prisma/prisma-tax-repository';
import { PrismaCompanyInvoiceRepository } from './repositories/prisma/prisma-company-invoice-repository';
import { CreateCompanyInvoiceDto } from './dto/create-company-invoice.dto';
import { UpdateCompanyInvoiceDto } from './dto/update-company-invoice.dto';
import { FindCompanyInvoicesQueryDto } from './dto/find-company-invoices-query.dto';
import { createCompanyInvoice } from './helpers/createCompanyInvoice';
import { updateCompanyInvoice } from './helpers/updateCompanyInvoice';
import { findCompanyInvoices } from './helpers/findCompanyInvoices';
import { findCompanyInvoice } from './helpers/findCompanyInvoice';
import { cancelCompanyInvoice } from './helpers/cancelCompanyInvoice';
import { deleteCompanyInvoice } from './helpers/deleteCompanyInvoice';
import { allocateInvoicePayment } from './helpers/allocateInvoicePayment';
import { unallocateInvoicePayment } from './helpers/unallocateInvoicePayment';
import { summarizeInvoices } from './helpers/summarizeInvoices';
import { findPaymentInvoices } from './helpers/findPaymentInvoices';

@Injectable()
export class CompanyInvoiceService {
  constructor(
    private readonly invoiceRepository: PrismaCompanyInvoiceRepository,
    private readonly companyRepository: PrismaCompanyRepository,
    private readonly taxRepository: PrismaTaxRepository,
  ) {}

  create(userId: string, companyId: string, dto: CreateCompanyInvoiceDto) {
    return createCompanyInvoice(
      userId,
      companyId,
      dto,
      this.invoiceRepository,
      this.companyRepository,
      this.taxRepository,
    );
  }

  findAll(
    userId: string,
    companyId: string,
    query: FindCompanyInvoicesQueryDto,
  ) {
    return findCompanyInvoices(
      userId,
      companyId,
      query,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  findOne(userId: string, companyId: string, invoiceId: string) {
    return findCompanyInvoice(
      userId,
      companyId,
      invoiceId,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  summary(userId: string, companyId: string) {
    return summarizeInvoices(
      userId,
      companyId,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  update(
    userId: string,
    companyId: string,
    invoiceId: string,
    dto: UpdateCompanyInvoiceDto,
  ) {
    return updateCompanyInvoice(
      userId,
      companyId,
      invoiceId,
      dto,
      this.invoiceRepository,
      this.companyRepository,
      this.taxRepository,
    );
  }

  cancel(userId: string, companyId: string, invoiceId: string) {
    return cancelCompanyInvoice(
      userId,
      companyId,
      invoiceId,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  remove(userId: string, companyId: string, invoiceId: string) {
    return deleteCompanyInvoice(
      userId,
      companyId,
      invoiceId,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  /** Um pagamento liquida faturas (a página da fatura, ou o «Liquida faturas» de um pagamento). */
  allocate(
    userId: string,
    companyId: string,
    paymentId: string,
    entries: { invoiceId: string; amount: number }[],
  ) {
    return allocateInvoicePayment(
      userId,
      companyId,
      paymentId,
      entries,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  unallocate(
    userId: string,
    companyId: string,
    invoiceId: string,
    allocationId: string,
  ) {
    return unallocateInvoicePayment(
      userId,
      companyId,
      invoiceId,
      allocationId,
      this.invoiceRepository,
      this.companyRepository,
    );
  }

  forPayment(userId: string, companyId: string, paymentId: string) {
    return findPaymentInvoices(
      userId,
      companyId,
      paymentId,
      this.invoiceRepository,
      this.companyRepository,
    );
  }
}

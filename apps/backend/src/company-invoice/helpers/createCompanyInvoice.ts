import { BadRequestException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTaxRepository } from 'src/tax/repositories/prisma/prisma-tax-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { CreateCompanyInvoiceDto } from '../dto/create-company-invoice.dto';
import { assertInvoiceRefs } from './assertInvoiceRefs';
import { buildInvoiceLines } from './buildInvoiceLines';
import { presentInvoice } from './presentInvoice';
import { todayUtc } from './todayUtc';

export async function createCompanyInvoice(
  userId: string,
  companyId: string,
  dto: CreateCompanyInvoiceDto,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
  taxRepository: PrismaTaxRepository,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes registar faturas numa empresa que não é tua',
      permission: 'invoices.create',
    },
  );

  await assertInvoiceRefs(companyId, dto, invoiceRepository);
  const issueDate = new Date(dto.issueDate);
  const dueDate = dto.dueDate ? new Date(dto.dueDate) : null;
  if (dueDate && dueDate < issueDate) {
    throw new BadRequestException('O vencimento não pode ser antes da emissão');
  }

  const { lines, totals } = await buildInvoiceLines(dto.lines, taxRepository);
  const number = dto.number.trim();
  const invoice = await invoiceRepository.create(
    companyId,
    userId,
    {
      direction: dto.direction,
      supplierId: dto.supplierId,
      number,
      issueDate,
      dueDate,
      currencyId: dto.currencyId ?? company.currencyId,
      ...totals,
      status: dto.status ?? 'open',
      notes: dto.notes?.trim() || null,
      softwareId: dto.softwareId ?? null,
    },
    lines,
    {
      periodDates: [issueDate],
      audit: {
        companyId,
        userId,
        entity: 'invoice',
        action: 'create',
        label: number,
      },
    },
  );
  return presentInvoice(invoice, todayUtc());
}

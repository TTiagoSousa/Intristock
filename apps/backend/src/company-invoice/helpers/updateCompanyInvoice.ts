import { BadRequestException, NotFoundException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaTaxRepository } from 'src/tax/repositories/prisma/prisma-tax-repository';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { UpdateCompanyInvoiceDto } from '../dto/update-company-invoice.dto';
import { InvoiceData } from '../repositories/company-invoice-repository';
import { assertInvoiceRefs } from './assertInvoiceRefs';
import { buildInvoiceLines } from './buildInvoiceLines';
import { presentInvoice } from './presentInvoice';
import { todayUtc } from './todayUtc';

/**
 * Edita uma fatura. O número, as datas, as notas e o software mudam sempre; a direção, o
 * fornecedor, a moeda e as linhas (que se substituem todas) só enquanto nada estiver pago — o
 * repositório confere-o com o trinco da fatura.
 */
export async function updateCompanyInvoice(
  userId: string,
  companyId: string,
  invoiceId: string,
  dto: UpdateCompanyInvoiceDto,
  invoiceRepository: PrismaCompanyInvoiceRepository,
  companyRepository: PrismaCompanyRepository,
  taxRepository: PrismaTaxRepository,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes editar faturas de uma empresa que não é tua',
    permission: 'invoices.edit',
  });

  const current = await invoiceRepository.findDetail(companyId, invoiceId);
  if (!current) throw new NotFoundException('Fatura não encontrada');
  await assertInvoiceRefs(companyId, dto, invoiceRepository);

  const issueDate = dto.issueDate ? new Date(dto.issueDate) : current.issueDate;
  const dueDate =
    dto.dueDate === undefined
      ? current.dueDate
      : dto.dueDate
        ? new Date(dto.dueDate)
        : null;
  if (dueDate && dueDate < issueDate) {
    throw new BadRequestException('O vencimento não pode ser antes da emissão');
  }

  const data: Partial<InvoiceData> = {
    number: dto.number?.trim(),
    issueDate: dto.issueDate ? issueDate : undefined,
    dueDate: dto.dueDate === undefined ? undefined : dueDate,
    notes: dto.notes === undefined ? undefined : dto.notes?.trim() || null,
    softwareId: dto.softwareId === undefined ? undefined : dto.softwareId,
    status: dto.status,
  };

  const changes = (field: 'direction' | 'supplierId' | 'currencyId') =>
    dto[field] !== undefined && dto[field] !== current[field];
  let needsUnpaid = false;
  for (const field of ['direction', 'supplierId', 'currencyId'] as const) {
    if (changes(field)) {
      data[field] = dto[field];
      needsUnpaid = true;
    }
  }

  let lines: Awaited<ReturnType<typeof buildInvoiceLines>>['lines'] | undefined;
  if (dto.lines) {
    const built = await buildInvoiceLines(dto.lines, taxRepository);
    lines = built.lines;
    Object.assign(data, built.totals);
    needsUnpaid = true;
  }

  const updated = await invoiceRepository.update(
    companyId,
    invoiceId,
    { data, lines, needsUnpaid },
    {
      // A data de antes e a de depois: nenhuma pode cair num período fechado
      periodDates: [current.issueDate, issueDate],
      audit: {
        companyId,
        userId,
        entity: 'invoice',
        action: 'update',
        label: data.number ?? current.number,
      },
    },
  );
  return presentInvoice(updated, todayUtc());
}

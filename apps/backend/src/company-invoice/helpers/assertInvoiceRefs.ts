import { BadRequestException } from '@nestjs/common';
import { PrismaCompanyInvoiceRepository } from '../repositories/prisma/prisma-company-invoice-repository';
import { InvoiceLineDto } from '../dto/create-company-invoice.dto';

/**
 * O que a fatura aponta tem de ser desta empresa: o fornecedor (ou cliente), os itens das
 * linhas e o software; a moeda tem de existir. Só confere o que vier.
 */
export async function assertInvoiceRefs(
  companyId: string,
  refs: {
    supplierId?: string;
    currencyId?: string;
    softwareId?: string | null;
    lines?: InvoiceLineDto[];
  },
  invoiceRepository: PrismaCompanyInvoiceRepository,
) {
  if (
    refs.supplierId &&
    !(await invoiceRepository.findSupplier(companyId, refs.supplierId))
  ) {
    throw new BadRequestException('O fornecedor não pertence a esta empresa');
  }
  if (
    refs.currencyId &&
    !(await invoiceRepository.findCurrency(refs.currencyId))
  ) {
    throw new BadRequestException('Moeda inválida');
  }
  if (
    refs.softwareId &&
    !(await invoiceRepository.findSoftware(companyId, refs.softwareId))
  ) {
    throw new BadRequestException('O software não pertence a esta empresa');
  }
  const itemIds = [
    ...new Set(
      (refs.lines ?? [])
        .map((line) => line.itemId)
        .filter((id): id is string => !!id),
    ),
  ];
  if (itemIds.length > 0) {
    const found = await invoiceRepository.findItems(companyId, itemIds);
    if (found.length !== itemIds.length)
      throw new BadRequestException(
        'Um item das linhas não pertence a esta empresa',
      );
  }
}

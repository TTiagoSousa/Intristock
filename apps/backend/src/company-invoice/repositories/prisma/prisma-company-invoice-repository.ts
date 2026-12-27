import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import { Prisma } from 'src/generated/prisma/client/client';
import { assertPeriodOpen } from 'src/company/helpers/assertPeriodOpen';
import { recordCompanyAudit } from 'src/company/helpers/recordCompanyAudit';
import {
  CompanyInvoiceRepository,
  InvoiceChange,
  InvoiceData,
  InvoiceLineInput,
  InvoiceListFilters,
  InvoiceWriteGuard,
} from '../company-invoice-repository';
import { resolveInvoiceStatus } from '../../helpers/resolveInvoiceStatus';
import {
  AllocationInvoice,
  AllocationPayment,
  PlanInvoiceAllocationsInput,
} from '../../helpers/planInvoiceAllocations';

const round = (value: number) => Math.round(value * 100) / 100;

/** Um trinco por fatura até ao fim da transação: as alocações dela, uma de cada vez. */
const lockInvoice = (tx: Prisma.TransactionClient, invoiceId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('company-invoice'), hashtext(${invoiceId}::text))`;

/** E um por pagamento: dois pedidos não usam o mesmo valor em duas faturas. */
const lockPaymentAllocations = (
  tx: Prisma.TransactionClient,
  paymentId: string,
) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('company-invoice-payment'), hashtext(${paymentId}::text))`;

// Os trincos sempre pela mesma ordem (o pagamento, depois as faturas por id): dois pedidos ao
// contrário um do outro não ficam à espera um do outro para sempre
const lockAll = async (
  tx: Prisma.TransactionClient,
  paymentIds: string[],
  invoiceIds: string[],
) => {
  for (const id of [...new Set(paymentIds)].sort())
    await lockPaymentAllocations(tx, id);
  for (const id of [...new Set(invoiceIds)].sort()) await lockInvoice(tx, id);
};

/**
 * Volta a somar o pago de cada fatura (as alocações) e põe o estado que daí sai
 * (`resolveInvoiceStatus`). Chama-se, com os trincos postos, depois de mexer nas alocações.
 */
export async function recalculateInvoices(
  tx: Prisma.TransactionClient,
  invoiceIds: string[],
) {
  for (const id of [...new Set(invoiceIds)]) {
    const invoice = await tx.companyInvoice.findUnique({
      where: { id },
      select: { status: true, totalAmount: true },
    });
    if (!invoice) continue;
    const sum = await tx.companyInvoicePayment.aggregate({
      where: { invoiceId: id },
      _sum: { amount: true },
    });
    const paidAmount = round(Number(sum._sum.amount ?? 0));
    await tx.companyInvoice.update({
      where: { id },
      data: {
        paidAmount,
        status: resolveInvoiceStatus(
          invoice.status,
          Number(invoice.totalAmount),
          paidAmount,
        ),
      },
    });
  }
}

/**
 * O gancho dos pagamentos: um pagamento que deixa de estar concluído (ou se apaga) deixa de
 * liquidar faturas. Tira as alocações dele e volta a pôr o pago e o estado de cada fatura, na
 * transação de quem chama.
 */
export async function releasePaymentAllocations(
  tx: Prisma.TransactionClient,
  paymentId: string,
) {
  const allocations = await tx.companyInvoicePayment.findMany({
    where: { paymentId },
    select: { invoiceId: true },
  });
  if (allocations.length === 0) return;
  const invoiceIds = allocations.map((allocation) => allocation.invoiceId);
  await lockAll(tx, [paymentId], invoiceIds);
  await tx.companyInvoicePayment.deleteMany({ where: { paymentId } });
  await recalculateInvoices(tx, invoiceIds);
}

const invoiceSnapshot = (invoice: {
  direction: string;
  supplierId: string | null;
  number: string;
  issueDate: Date;
  dueDate: Date | null;
  currencyId: string;
  totalAmount: Prisma.Decimal | number;
  paidAmount?: Prisma.Decimal | number;
  status: string;
  notes: string | null;
}) => ({
  direction: invoice.direction,
  supplierId: invoice.supplierId,
  number: invoice.number,
  issueDate: invoice.issueDate.toISOString().slice(0, 10),
  dueDate: invoice.dueDate ? invoice.dueDate.toISOString().slice(0, 10) : null,
  currencyId: invoice.currencyId,
  totalAmount: Number(invoice.totalAmount),
  paidAmount:
    invoice.paidAmount === undefined ? undefined : Number(invoice.paidAmount),
  status: invoice.status,
  notes: invoice.notes,
});

const listInclude = {
  supplier: { select: { id: true, name: true, slug: true } },
  currency: { select: { id: true, shortCode: true, symbol: true } },
} satisfies Prisma.CompanyInvoiceInclude;

const detailInclude = {
  ...listInclude,
  software: { select: { id: true, name: true, slug: true } },
  createdBy: { select: { id: true, fullName: true } },
  lines: {
    orderBy: { position: 'asc' },
    include: {
      item: { select: { id: true, name: true } },
      tax: { select: { id: true, name: true, rate: true } },
    },
  },
  payments: {
    orderBy: { createdAt: 'asc' },
    include: {
      payment: {
        select: {
          id: true,
          paymentDate: true,
          paymentType: true,
          amount: true,
          exchangeRate: true,
          reference: true,
          description: true,
          status: true,
          currency: { select: { id: true, shortCode: true, symbol: true } },
        },
      },
    },
  },
} satisfies Prisma.CompanyInvoiceInclude;

const lineRows = (lines: InvoiceLineInput[]) =>
  lines.map((line) => ({
    itemId: line.itemId,
    description: line.description,
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    netAmount: line.netAmount,
    taxId: line.taxId,
    taxRate: line.taxRate,
    taxAmount: line.taxAmount,
    totalAmount: line.totalAmount,
    position: line.position,
  }));

@Injectable()
export class PrismaCompanyInvoiceRepository implements CompanyInvoiceRepository {
  constructor(private readonly prisma: PrismaService) {}

  findSupplier(companyId: string, supplierId: string) {
    return this.prisma.companySupplier.findFirst({
      where: { id: supplierId, companyId },
      select: { id: true, name: true, currencyId: true },
    });
  }

  findItems(companyId: string, itemIds: string[]) {
    return this.prisma.companyItem.findMany({
      where: { id: { in: itemIds }, companyId },
      select: { id: true },
    });
  }

  findSoftware(companyId: string, softwareId: string) {
    return this.prisma.companySoftware.findFirst({
      where: { id: softwareId, companyId },
      select: { id: true },
    });
  }

  findCurrency(currencyId: string) {
    return this.prisma.currency.findUnique({
      where: { id: currencyId },
      select: { id: true, shortCode: true, symbol: true, rate: true },
    });
  }

  /** As cotações (unidades por dólar) das moedas dadas, para passar à moeda da empresa. */
  async findCurrencyRates(currencyIds: string[]) {
    const rows = await this.prisma.currency.findMany({
      where: { id: { in: [...new Set(currencyIds)] } },
      select: { id: true, rate: true },
    });
    return new Map(rows.map((row) => [row.id, row.rate]));
  }

  async create(
    companyId: string,
    createdById: string,
    data: InvoiceData,
    lines: InvoiceLineInput[],
    guard: InvoiceWriteGuard,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await assertPeriodOpen(tx, companyId, guard.periodDates);
      const invoice = await tx.companyInvoice.create({
        data: {
          ...data,
          companyId,
          createdById,
          lines: { create: lineRows(lines) },
        },
        include: detailInclude,
      });
      await recordCompanyAudit(tx, {
        ...guard.audit,
        entityId: invoice.id,
        after: invoiceSnapshot(invoice),
      });
      return invoice;
    });
  }

  /**
   * Edita a fatura com o trinco dela: a direção, o fornecedor, a moeda e as linhas só mudam sem
   * alocações (vê-se aqui dentro, para um pagamento que chega a meio não ficar a pagar outra
   * coisa). O total não fica abaixo do que já está pago.
   */
  async update(
    companyId: string,
    id: string,
    change: InvoiceChange,
    guard: InvoiceWriteGuard,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockInvoice(tx, id);
      const before = await tx.companyInvoice.findFirst({
        where: { id, companyId },
      });
      if (!before) throw new NotFoundException('Fatura não encontrada');
      if (before.status === 'cancelled')
        throw new BadRequestException('Uma fatura cancelada já não se edita');
      await assertPeriodOpen(tx, companyId, guard.periodDates);

      const allocations = await tx.companyInvoicePayment.count({
        where: { invoiceId: id },
      });
      if (change.needsUnpaid && allocations > 0) {
        throw new ConflictException(
          'A fatura já tem pagamentos: as linhas, o fornecedor, a direção e a moeda só mudam depois de os tirar',
        );
      }
      if (change.data.status === 'draft' && allocations > 0) {
        throw new ConflictException(
          'Uma fatura com pagamentos não volta a rascunho',
        );
      }

      if (change.lines)
        await tx.companyInvoiceLine.deleteMany({ where: { invoiceId: id } });
      await tx.companyInvoice.update({
        where: { id },
        data: {
          ...change.data,
          ...(change.lines
            ? { lines: { create: lineRows(change.lines) } }
            : {}),
        },
      });
      await recalculateInvoices(tx, [id]);

      const after = await tx.companyInvoice.findUniqueOrThrow({
        where: { id },
        include: detailInclude,
      });
      await recordCompanyAudit(tx, {
        ...guard.audit,
        entityId: id,
        before: invoiceSnapshot(before),
        after: invoiceSnapshot(after),
      });
      return after;
    });
  }

  /** Cancela (sem nada pago): deixa de contar no que está por pagar e não aceita pagamentos. */
  async cancel(companyId: string, id: string, guard: InvoiceWriteGuard) {
    return this.prisma.$transaction(async (tx) => {
      await lockInvoice(tx, id);
      const before = await tx.companyInvoice.findFirst({
        where: { id, companyId },
      });
      if (!before) throw new NotFoundException('Fatura não encontrada');
      if (before.status === 'cancelled')
        throw new BadRequestException('A fatura já está cancelada');
      await assertPeriodOpen(tx, companyId, [before.issueDate]);
      if (
        (await tx.companyInvoicePayment.count({ where: { invoiceId: id } })) > 0
      ) {
        throw new ConflictException(
          'A fatura tem pagamentos: tira-os antes de a cancelar',
        );
      }
      const after = await tx.companyInvoice.update({
        where: { id },
        data: { status: 'cancelled' },
        include: detailInclude,
      });
      await recordCompanyAudit(tx, {
        ...guard.audit,
        entityId: id,
        before: invoiceSnapshot(before),
        after: invoiceSnapshot(after),
      });
      return after;
    });
  }

  /** Apaga (só sem alocações), com as linhas. */
  async delete(companyId: string, id: string, guard: InvoiceWriteGuard) {
    await this.prisma.$transaction(async (tx) => {
      await lockInvoice(tx, id);
      const before = await tx.companyInvoice.findFirst({
        where: { id, companyId },
      });
      if (!before) throw new NotFoundException('Fatura não encontrada');
      await assertPeriodOpen(tx, companyId, [before.issueDate]);
      if (
        (await tx.companyInvoicePayment.count({ where: { invoiceId: id } })) > 0
      ) {
        throw new ConflictException(
          'A fatura tem pagamentos: só se apaga sem eles',
        );
      }
      await tx.companyInvoice.delete({ where: { id } });
      await recordCompanyAudit(tx, {
        ...guard.audit,
        entityId: id,
        before: invoiceSnapshot(before),
        after: null,
      });
    });
  }

  findDetail(companyId: string, id: string) {
    return this.prisma.companyInvoice.findFirst({
      where: { id, companyId },
      include: detailInclude,
    });
  }

  private listWhere(
    companyId: string,
    filters: InvoiceListFilters,
  ): Prisma.CompanyInvoiceWhereInput {
    const and: Prisma.CompanyInvoiceWhereInput[] = [{ companyId }];
    if (filters.direction) and.push({ direction: filters.direction });
    if (filters.status) and.push({ status: filters.status });
    if (filters.supplierId) and.push({ supplierId: filters.supplierId });
    if (filters.openOnly) and.push({ status: { in: ['open', 'partial'] } });
    if (filters.overdue)
      and.push({
        status: { in: ['open', 'partial'] },
        dueDate: { lt: filters.today },
      });
    if (filters.from || filters.to)
      and.push({ issueDate: { gte: filters.from, lte: filters.to } });
    const q = filters.q?.trim();
    if (q) {
      and.push({
        OR: [
          { number: { contains: q, mode: 'insensitive' } },
          { notes: { contains: q, mode: 'insensitive' } },
          { supplier: { name: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }
    return { AND: and };
  }

  async findPage(
    companyId: string,
    filters: InvoiceListFilters,
    pagination: { skip: number; take: number },
  ) {
    const where = this.listWhere(companyId, filters);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.companyInvoice.findMany({
        where,
        orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
        skip: pagination.skip,
        take: pagination.take,
        include: listInclude,
      }),
      this.prisma.companyInvoice.count({ where }),
    ]);
    return { items, total };
  }

  /** As emitidas e pagas em parte, para a antiguidade e o que está por pagar. */
  findOutstanding(companyId: string) {
    return this.prisma.companyInvoice.findMany({
      where: { companyId, status: { in: ['open', 'partial'] } },
      select: {
        direction: true,
        status: true,
        dueDate: true,
        totalAmount: true,
        paidAmount: true,
        currencyId: true,
      },
    });
  }

  /** As faturas que um pagamento liquida (o detalhe dele). */
  findPaymentAllocations(companyId: string, paymentId: string) {
    return this.prisma.companyInvoicePayment.findMany({
      where: { paymentId, invoice: { companyId } },
      orderBy: { createdAt: 'asc' },
      include: {
        invoice: {
          select: {
            id: true,
            number: true,
            direction: true,
            status: true,
            totalAmount: true,
            paidAmount: true,
            dueDate: true,
            currency: { select: { id: true, shortCode: true, symbol: true } },
          },
        },
      },
    });
  }

  /**
   * Grava as alocações de um pagamento (cada uma passa a ter o valor dado), com os trincos do
   * pagamento e das faturas: lê tudo outra vez lá dentro, confere com `plan`
   * (`planInvoiceAllocations`, lança 400) e volta a pôr o pago e o estado das faturas.
   */
  async allocate(
    companyId: string,
    companyCurrencyId: string,
    paymentId: string,
    entries: { invoiceId: string; amount: number }[],
    plan: (
      input: PlanInvoiceAllocationsInput,
    ) => { invoiceId: string; amount: number }[],
    guard: InvoiceWriteGuard,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await lockAll(
        tx,
        [paymentId],
        entries.map((entry) => entry.invoiceId),
      );

      const paymentRow = await tx.companyPayment.findFirst({
        where: { id: paymentId, companyId },
        select: {
          id: true,
          companyId: true,
          status: true,
          paymentType: true,
          supplierId: true,
          currencyId: true,
          amount: true,
          exchangeRate: true,
          paymentDate: true,
        },
      });
      if (!paymentRow) throw new NotFoundException('Pagamento não encontrado');
      await assertPeriodOpen(tx, companyId, [
        paymentRow.paymentDate,
        ...guard.periodDates,
      ]);

      const payment: AllocationPayment = {
        ...paymentRow,
        amount: Number(paymentRow.amount),
        exchangeRate: Number(paymentRow.exchangeRate),
      };
      const invoiceRows = await tx.companyInvoice.findMany({
        where: {
          id: { in: entries.map((entry) => entry.invoiceId) },
          companyId,
        },
      });
      const invoices = new Map<string, AllocationInvoice>(
        invoiceRows.map((row) => [
          row.id,
          { ...row, totalAmount: Number(row.totalAmount) },
        ]),
      );
      const others = await tx.companyInvoicePayment.groupBy({
        by: ['invoiceId'],
        where: {
          invoiceId: { in: invoiceRows.map((row) => row.id) },
          paymentId: { not: paymentId },
        },
        _sum: { amount: true },
      });
      const existing = await tx.companyInvoicePayment.findMany({
        where: { paymentId },
        select: {
          invoiceId: true,
          amount: true,
          invoice: { select: { currencyId: true } },
        },
      });

      const planned = plan({
        payment,
        companyCurrencyId,
        invoices,
        paidByOthers: new Map(
          others.map((row) => [row.invoiceId, Number(row._sum.amount ?? 0)]),
        ),
        existing: existing.map((row) => ({
          invoiceId: row.invoiceId,
          amount: Number(row.amount),
          invoiceCurrencyId: row.invoice.currencyId,
        })),
        entries,
      });

      for (const entry of planned) {
        await tx.companyInvoicePayment.upsert({
          where: {
            invoiceId_paymentId: { invoiceId: entry.invoiceId, paymentId },
          },
          create: {
            invoiceId: entry.invoiceId,
            paymentId,
            amount: entry.amount,
          },
          update: { amount: entry.amount },
        });
      }
      await recalculateInvoices(
        tx,
        planned.map((entry) => entry.invoiceId),
      );

      for (const entry of planned) {
        const before = existing.find(
          (row) => row.invoiceId === entry.invoiceId,
        );
        await recordCompanyAudit(tx, {
          ...guard.audit,
          entityId: entry.invoiceId,
          label: invoices.get(entry.invoiceId)?.number ?? guard.audit.label,
          before: {
            paymentId,
            allocated: before ? Number(before.amount) : null,
          },
          after: { paymentId, allocated: entry.amount },
        });
      }
      return planned;
    });
  }

  /** Tira uma alocação (a fatura volta a ter isso por pagar). */
  async unallocate(
    companyId: string,
    invoiceId: string,
    allocationId: string,
    guard: InvoiceWriteGuard,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const allocation = await tx.companyInvoicePayment.findFirst({
        where: { id: allocationId, invoiceId, invoice: { companyId } },
        include: {
          payment: { select: { paymentDate: true } },
          invoice: { select: { number: true } },
        },
      });
      if (!allocation) throw new NotFoundException('Alocação não encontrada');
      await lockAll(tx, [allocation.paymentId], [invoiceId]);
      await assertPeriodOpen(tx, companyId, [
        allocation.payment.paymentDate,
        ...guard.periodDates,
      ]);
      await tx.companyInvoicePayment.delete({ where: { id: allocationId } });
      await recalculateInvoices(tx, [invoiceId]);
      await recordCompanyAudit(tx, {
        ...guard.audit,
        entityId: invoiceId,
        label: allocation.invoice.number,
        before: {
          paymentId: allocation.paymentId,
          allocated: Number(allocation.amount),
        },
        after: { paymentId: allocation.paymentId, allocated: null },
      });
    });
  }
}

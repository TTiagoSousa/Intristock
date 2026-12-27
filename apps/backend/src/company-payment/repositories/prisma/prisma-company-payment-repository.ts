import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';
import {
  CompanyAssetInput,
  CompanyPaymentChange,
  CompanyPaymentItemInput,
  CompanyPaymentRepository,
  CompanyPaymentTaxInput,
  CompanyPaymentWithLines,
  CompanyStockMovementInput,
  CompanyPaymentListFilters,
  MonthlyTotalsFilters,
  PaginatedCompanyPayments,
  PaymentAuditHook,
  PaymentSettledLinks,
  PaymentUnsettle,
} from '../company-payment-repository';
import { StockGuard } from 'src/company-stock/repositories/company-stock-repository';
import { paymentListQuery } from '../../helpers/paymentListQuery';
import { releasePaymentAllocations } from 'src/company-invoice/repositories/prisma/prisma-company-invoice-repository';
import { checkStockGuard } from 'src/company-stock/repositories/prisma/prisma-company-stock-repository';
import {
  CompanyMember,
  CompanyMemberPay,
  CompanyPayment,
  Prisma,
} from 'src/generated/prisma/client/client';

@Injectable()
export class PrismaCompanyPaymentRepository implements CompanyPaymentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createWithLines(
    data: {
      companyId: string;
      paymentType: string;
      partyType: string;
      supplierId?: string;
      memberId?: string;
      memberPayId?: string;
      memberPayPeriod?: string;
      softwareId?: string;
      softwareCategory?: string;
      recurringId?: string;
      recurringPeriod?: string;
      fromBankAccountId?: string;
      toBankAccountId?: string;
      amount: number;
      currencyId: string;
      exchangeRate: number;
      rateSource: string;
      description?: string;
      reference?: string;
      paymentDate: Date;
      status?: string;
      taxes: CompanyPaymentTaxInput[];
      items: CompanyPaymentItemInput[];
      // Derivados das linhas: uma linha de um item `stock` dá entrada em stock,
      // uma de um item `asset` cria um registo de imobilizado. Entram na mesma
      // transação para não haver pagamento sem o seu reflexo.
      stockMovements: CompanyStockMovementInput[];
      assets: CompanyAssetInput[];
      companyCurrencyId: string;
    },
    stockGuard?: StockGuard,
    audit?: PaymentAuditHook,
  ): Promise<CompanyPaymentWithLines | null> {
    // Um período de um salário paga-se uma vez: a verificação e a criação vão juntas, com o
    // trinco do período (ver `lockMemberPeriod`). `null` se já está pago. Uma venda vê o
    // saldo (e o custo do que sai) com o stock dos itens trancado, também na mesma transação.
    const { memberPayId, memberPayPeriod: period, recurringId, recurringPeriod } = data;
    if ((memberPayId && period) || (recurringId && recurringPeriod) || stockGuard || audit) {
      return this.prisma.$transaction(async (tx) => {
        if (memberPayId && period) {
          await this.lockMemberPeriod(tx, memberPayId, period);
          if (await this.findCompletedPeriod(tx, memberPayId, period))
            return null;
        }
        // Um período de um pagamento recorrente também se regista uma vez só (qualquer estado:
        // a base só deixa um pagamento por período), com o trinco dele
        if (recurringId && recurringPeriod) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('company-recurring-payment'), hashtext(${recurringId}::text || '|' || ${recurringPeriod}::text))`;
          if (await tx.companyPayment.findFirst({ where: { recurringId, recurringPeriod }, select: { id: true } }))
            return null;
        }
        await checkStockGuard(tx, data.companyId, stockGuard);
        const created = await this.createPayment(tx, data);
        if (audit) await audit(tx, created);
        return created;
      });
    }

    return this.createPayment(this.prisma, data);
  }

  /**
   * O trinco do banco de horas (`time-tracking:settle:<cliente>` ou `payout:<pessoa>`), o
   * mesmo do `PrismaTimeTrackingRepository.locked`: desfazer uma liquidação ou um payout espera
   * por quem está a pagar as horas desse cliente ou dessa pessoa.
   */
  private lockTimeTracking(tx: Prisma.TransactionClient, key: string) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`time-tracking:${key}`}::text))`;
  }

  /** O que conta um pagamento concluído como pago (ver `PaymentSettledLinks`). */
  async findSettledLinks(paymentId: string): Promise<PaymentSettledLinks> {
    const [settlement, payout, memberIncome, expense] = await Promise.all([
      this.prisma.timeTrackingSettlement.findUnique({
        where: { companyPaymentId: paymentId },
        select: { id: true, clientId: true },
      }),
      this.prisma.timeTrackingPayout.findUnique({
        where: { companyPaymentId: paymentId },
        select: {
          id: true,
          personId: true,
          personalIncome: { select: { id: true, userId: true } },
        },
      }),
      this.prisma.personalIncome.findUnique({
        where: { companyPaymentId: paymentId },
        select: { id: true, userId: true },
      }),
      this.prisma.personalExpense.findUnique({
        where: { companyPaymentId: paymentId },
        select: { id: true },
      }),
    ]);
    return { settlement, payout, memberIncome, expense };
  }

  /** Desfaz, dentro da transação e com os trincos, o que contava o pagamento como pago. */
  private async applyUnsettle(
    tx: Prisma.TransactionClient,
    unsettle: PaymentUnsettle,
  ) {
    if (unsettle.settlement) {
      await this.lockTimeTracking(tx, `settle:${unsettle.settlement.clientId}`);
      // As alocações saem com ela (cascade): as horas voltam a estar por pagar
      await tx.timeTrackingSettlement.deleteMany({
        where: { id: unsettle.settlement.id },
      });
    }
    if (unsettle.payout) {
      await this.lockTimeTracking(tx, `payout:${unsettle.payout.personId}`);
      await tx.timeTrackingPayout.deleteMany({
        where: { id: unsettle.payout.id },
      });
    }
    if (unsettle.deleteIncomeIds.length > 0) {
      await tx.personalIncome.deleteMany({
        where: { id: { in: unsettle.deleteIncomeIds } },
      });
    }
    if (unsettle.unlinkExpenseId) {
      await tx.personalExpense.updateMany({
        where: { id: unsettle.unlinkExpenseId },
        data: { companyPaymentId: null },
      });
    }
  }

  /**
   * Um trinco (até ao fim da transação) por salário e período: dois pedidos ao mesmo tempo
   * para o mesmo período esperam um pelo outro, e o segundo já vê o primeiro. A base não o
   * garante sozinha — um índice único parcial não se escreve no schema do Prisma.
   */
  private lockMemberPeriod(tx: Prisma.TransactionClient, memberPayId: string, period: string) {
    return tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('company-member-pay'), hashtext(${memberPayId}::text || '|' || ${period}::text))`;
  }

  // Um pagamento concluído (que não este) desse período desse salário
  private findCompletedPeriod(
    tx: Prisma.TransactionClient,
    memberPayId: string,
    period: string,
    exceptId?: string,
  ) {
    return tx.companyPayment.findFirst({
      where: {
        memberPayId,
        memberPayPeriod: period,
        status: 'completed',
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
  }

  private createPayment(
    client: Prisma.TransactionClient,
    data: Parameters<PrismaCompanyPaymentRepository['createWithLines']>[0],
  ): Promise<CompanyPaymentWithLines> {
    const {
      taxes,
      items,
      stockMovements,
      assets,
      companyCurrencyId,
      ...payment
    } = data;

    // Pagamento, impostos, itens, movimentos de stock e ativos são criados
    // juntos — tudo ou nada
    return client.companyPayment.create({
      data: {
        ...payment,
        taxes: {
          create: taxes.map((tax) => ({
            taxId: tax.taxId,
            calculationType: tax.calculationType,
            rate: tax.rate,
            netAmount: tax.netAmount ?? 0,
            taxAmount: tax.taxAmount ?? 0,
            totalAmount: tax.totalAmount ?? 0,
          })),
        },
        items: {
          create: items.map((item) => ({
            itemId: item.itemId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: item.totalPrice,
          })),
        },
        stockMovements: {
          create: stockMovements.map((movement) => ({
            companyId: payment.companyId,
            itemId: movement.itemId,
            type: movement.type,
            quantity: movement.quantity,
            unitCost: movement.unitCost,
            sourceType: 'payment',
            occurredAt: payment.paymentDate,
          })),
        },
        assets: {
          create: assets.map((asset) => ({
            companyId: payment.companyId,
            itemId: asset.itemId,
            name: asset.name,
            category: asset.category,
            acquisitionDate: payment.paymentDate,
            acquisitionValue: asset.acquisitionValue,
            // O ativo conta-se na moeda da empresa, venha a compra na que vier
            currencyId: companyCurrencyId,
            depreciationRate: asset.depreciationRate,
          })),
        },
      },
      include: { taxes: true, items: true },
    });
  }

  async findByIdWithItems(id: string) {
    return this.prisma.companyPayment.findUnique({ where: { id }, include: { items: true } });
  }

  /**
   * Alterar um pagamento e, se for caso disso, o rasto que ele deixou.
   *
   * Tudo numa transação: um pagamento que passa a concluído sem o stock a
   * acompanhar — ou ao contrário — seria pior do que a alteração não ter
   * acontecido de todo.
   */
  async updateWithEffects(
    id: string,
    change: CompanyPaymentChange,
  ): Promise<CompanyPaymentWithLines | null> {
    return this.prisma.$transaction(async (tx) => {
      // Passa a concluído um pagamento de um período de salário: o mesmo trinco do criar, e
      // `null` se outro já o pagou entretanto
      if (change.memberPeriod) {
        const { memberPayId, period } = change.memberPeriod;
        await this.lockMemberPeriod(tx, memberPayId, period);
        if (await this.findCompletedPeriod(tx, memberPayId, period, id)) return null;
      }

      // Deixou de estar concluído: a liquidação, o payout, os ganhos e a ligação da despesa
      if (change.unsettle) await this.applyUnsettle(tx, change.unsettle);
      // E deixa de liquidar faturas: as alocações saem e o pago delas volta a contar-se
      if (change.unsettle) await releasePaymentAllocations(tx, id);

      // O saldo do stock com os itens trancados, antes de mexer nos movimentos (lança e a
      // transação volta atrás)
      const current = await tx.companyPayment.findUnique({
        where: { id },
        select: { companyId: true },
      });
      if (current)
        await checkStockGuard(tx, current.companyId, change.stockGuard);

      if (change.clearEffects) {
        await tx.companyStockMovement.deleteMany({ where: { paymentId: id } });
      }

      const payment = await tx.companyPayment.update({
        where: { id },
        data: change.data,
        include: { taxes: true, items: true },
      });

      // Outra taxa: o que a compra criou passa a valer na nova. Só as entradas
      // de stock — o custo de uma saída é o médio do momento, não o da compra.
      if (change.rescale !== undefined && change.rescale !== 1) {
        const factor = change.rescale.toString();

        await tx.$executeRaw`
          UPDATE "CompanyStockMovement"
             SET "unitCost" = ROUND("unitCost" * ${factor}::numeric, 4)
           WHERE "paymentId" = ${id} AND type = 'in' AND "unitCost" IS NOT NULL`;
        await tx.$executeRaw`
          UPDATE "CompanyAsset"
             SET "acquisitionValue" = ROUND("acquisitionValue" * ${factor}::numeric, 2)
           WHERE "paymentId" = ${id}`;
      }

      // A data dos movimentos segue a do pagamento: eles aconteceram quando
      // ele aconteceu
      if (change.occurredAt) {
        await tx.companyStockMovement.updateMany({
          where: { paymentId: id },
          data: { occurredAt: change.occurredAt },
        });
      }

      if (change.effects) {
        for (const movement of change.effects.stockMovements) {
          await tx.companyStockMovement.create({
            data: {
              companyId: payment.companyId,
              itemId: movement.itemId,
              type: movement.type,
              quantity: movement.quantity,
              unitCost: movement.unitCost,
              sourceType: 'payment',
              paymentId: id,
              occurredAt: payment.paymentDate,
            },
          });
        }

        for (const asset of change.effects.assets) {
          await tx.companyAsset.create({
            data: {
              companyId: payment.companyId,
              paymentId: id,
              itemId: asset.itemId,
              name: asset.name,
              category: asset.category,
              acquisitionDate: payment.paymentDate,
              acquisitionValue: asset.acquisitionValue,
              currencyId: change.currencyId,
              depreciationRate: asset.depreciationRate,
            },
          });
        }
      }

      if (change.audit) await change.audit(tx, payment);
      return payment;
    });
  }

  /** Quantas faturas este pagamento liquida (as alocações) */
  countInvoiceAllocations(paymentId: string) {
    return this.prisma.companyInvoicePayment.count({ where: { paymentId } });
  }

  async findById(id: string): Promise<CompanyPayment | null> {
    return this.prisma.companyPayment.findUnique({ where: { id } });
  }

  // Quem apaga o pagamento precisa de saber que ficheiros ficam órfãos no
  // bucket para os poder remover de lá também
  async findDocuments(paymentId: string) {
    return this.prisma.companyPaymentDocument.findMany({
      where: { paymentId },
      select: { storageKey: true, storageProvider: true },
    });
  }

  // As linhas apontam para o pagamento com FK obrigatória, por isso saem
  // primeiro. Tudo na mesma transação — meio pagamento apagado era pior do que
  // nenhum.
  async delete(
    id: string,
    stockGuard?: StockGuard,
    audit?: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const payment = await tx.companyPayment.findUnique({
        where: { id },
        select: { companyId: true },
      });
      if (!payment) return;
      // As horas do banco de horas com os trincos de quem as paga (como ao tirar de concluído)
      const links = await Promise.all([
        tx.timeTrackingSettlement.findUnique({
          where: { companyPaymentId: id },
          select: { clientId: true },
        }),
        tx.timeTrackingPayout.findUnique({
          where: { companyPaymentId: id },
          select: { personId: true },
        }),
      ]);
      if (links[0])
        await this.lockTimeTracking(tx, `settle:${links[0].clientId}`);
      if (links[1])
        await this.lockTimeTracking(tx, `payout:${links[1].personId}`);
      // Sem a compra, o stock dos itens dela não pode ficar negativo: visto com eles trancados
      await checkStockGuard(tx, payment.companyId, stockGuard);

      await tx.companyPaymentItem.deleteMany({ where: { paymentId: id } });
      await tx.companyPaymentTax.deleteMany({ where: { paymentId: id } });
      await tx.companyPaymentDocument.deleteMany({ where: { paymentId: id } });
      // O stock que a compra trouxe vai atrás dela: uma quantidade sem a compra
      // que a explica não é informação nenhuma. A FK é RESTRICT, por isso sem
      // isto o delete falhava.
      //
      // Os ativos NÃO saem aqui, de propósito: o helper recusa apagar a compra
      // enquanto eles existirem. Se algum escapasse, a FK rebentava a transação
      // — ruidoso, mas muito melhor do que deitar fora a ficha da máquina.
      await tx.companyStockMovement.deleteMany({ where: { paymentId: id } });
      // Um pagamento do banco de horas desfaz-se com ele: as horas voltam a estar por pagar (as
      // alocações saem com a liquidação ou o payout)
      await tx.timeTrackingSettlement.deleteMany({
        where: { companyPaymentId: id },
      });
      await tx.timeTrackingPayout.deleteMany({
        where: { companyPaymentId: id },
      });
      // As faturas que ele liquidava voltam a ter isso por pagar
      await releasePaymentAllocations(tx, id);
      await tx.companyPayment.delete({ where: { id } });
      if (audit) await audit(tx);
    });
  }

  /** O ganho pessoal de um payout do banco de horas pago com este pagamento (se houver). */
  findTimeTrackingPayoutIncome(paymentId: string) {
    return this.prisma.timeTrackingPayout
      .findUnique({ where: { companyPaymentId: paymentId }, select: { personalIncome: { select: { id: true, userId: true } } } })
      .then((row) => row?.personalIncome ?? null);
  }

  deletePersonalIncome(id: string) {
    return this.prisma.personalIncome.deleteMany({ where: { id } });
  }

  // A página e a contagem saem na mesma transação: com dois pedidos soltos, um
  // pagamento criado a meio deixava o total a não bater com o que se mostra
  // Os pagos e recebidos desde uma data, com os filtros do gráfico: só o que as
  // contas por mês precisam (as transferências internas ficam de fora)
  async findForMonthlyTotals(companyId: string, filters: MonthlyTotalsFilters) {
    return this.prisma.companyPayment.findMany({
      where: {
        companyId,
        paymentType: { in: ['pay', 'receive'] },
        status: { in: filters.statuses },
        paymentDate: { gte: filters.from, lte: filters.until },
        ...(filters.supplierId ? { supplierId: filters.supplierId } : {}),
        ...(filters.supplierGroupId
          ? { supplier: { groupId: filters.supplierGroupId } }
          : {}),
      },
      select: {
        amount: true,
        exchangeRate: true,
        paymentDate: true,
        paymentType: true,
      },
    });
  }

  async findMember(companyId: string, memberId: string): Promise<CompanyMember | null> {
    return this.prisma.companyMember.findFirst({ where: { id: memberId, companyId } });
  }

  async findSoftware(companyId: string, softwareId: string) {
    return this.prisma.companySoftware.findFirst({
      where: { id: softwareId, companyId },
      select: { id: true },
    });
  }

  async findMemberPay(memberId: string, memberPayId: string): Promise<CompanyMemberPay | null> {
    return this.prisma.companyMemberPay.findFirst({ where: { id: memberPayId, memberId } });
  }

  // Só os concluídos contam como pagos: um rascunho ainda é uma intenção (e não tira o
  // período dos próximos pagamentos)
  async findPaidMemberPeriod(memberPayId: string, period: string): Promise<CompanyPayment | null> {
    return this.prisma.companyPayment.findFirst({
      where: { memberPayId, memberPayPeriod: period, status: 'completed' },
    });
  }

  /** Apaga um pagamento acabado de criar (o que vinha a seguir falhou), com as linhas dele. */
  async discard(companyId: string, id: string): Promise<boolean> {
    const payment = await this.prisma.companyPayment.findFirst({ where: { id, companyId }, select: { id: true } });
    if (!payment) return false;
    await this.delete(id);
    return true;
  }

  async findAllByCompanyId(
    companyId: string,
    pagination: { skip: number; take: number },
    filters: CompanyPaymentListFilters = {},
  ): Promise<PaginatedCompanyPayments> {
    const { where, orderBy } = paymentListQuery(companyId, filters);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.companyPayment.findMany({
        where,
        orderBy,
        skip: pagination.skip,
        take: pagination.take,
        include: {
          supplier: true,
          member: { select: { id: true, name: true, user: { select: { fullName: true } } } },
          currency: true,
          software: { select: { id: true, name: true, slug: true } },
          fromBankAccount: true,
          toBankAccount: true,
          taxes: { include: { tax: true } },
          // O nome do item vive na tabela dele — sem isto a linha era só um uuid
          items: { include: { item: true } },
        },
      }),
      this.prisma.companyPayment.count({ where }),
    ]);

    return { items, total };
  }
}

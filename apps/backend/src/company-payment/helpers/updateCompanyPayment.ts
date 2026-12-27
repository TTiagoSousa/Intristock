import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaCompanyPaymentRepository } from '../repositories/prisma/prisma-company-payment-repository';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import { PrismaCompanySupplierRepository } from 'src/company-supplier/repositories/prisma/prisma-company-supplier-repository';
import { PrismaBankAccountRepository } from 'src/bank-account/repositories/prisma/prisma-bank-account-repository';
import { PrismaCompanyItemRepository } from 'src/company-item/repositories/prisma/prisma-company-item-repository';
import { PrismaCompanyStockRepository } from 'src/company-stock/repositories/prisma/prisma-company-stock-repository';
import { PrismaCompanyAssetRepository } from 'src/company-asset/repositories/prisma/prisma-company-asset-repository';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { StockMovementWithItem } from 'src/company-stock/repositories/company-stock-repository';
import { UpdateCompanyPaymentDto } from '../dto/update-company-payment.dto';
import { derivePaymentEffects } from './derivePaymentEffects';
import { PaymentRateLookup, resolvePaymentRate } from './resolvePaymentRate';
import { checkPaymentStock, PaymentStockPlan } from './checkPaymentStock';
import { toStockCostMethod } from 'src/company-stock/helpers/stockOutflowUnitCost';
import { planPaymentUnsettle } from './planPaymentUnsettle';
import { PaymentUnsettle } from '../repositories/company-payment-repository';
import { paymentAuditFields, paymentAuditLabel } from './paymentAuditFields';

export async function updateCompanyPayment(
  userId: string,
  companyId: string,
  paymentId: string,
  dto: UpdateCompanyPaymentDto,
  companyPaymentRepository: PrismaCompanyPaymentRepository,
  companyRepository: PrismaCompanyRepository,
  companySupplierRepository: PrismaCompanySupplierRepository,
  bankAccountRepository: PrismaBankAccountRepository,
  companyItemRepository: PrismaCompanyItemRepository,
  stockRepository: PrismaCompanyStockRepository,
  assetRepository: PrismaCompanyAssetRepository,
  rateLookup: PaymentRateLookup,
) {
  const company = await assertCompanyAccess(
    userId,
    companyId,
    companyRepository,
    {
      notYours: 'Não podes editar pagamentos de uma empresa que não é tua',
      permission: 'payments.edit',
    },
  );

  const payment = await companyPaymentRepository.findByIdWithItems(paymentId);

  // Sem o segundo teste, quem soubesse o id editava o pagamento de outra
  // empresa através de uma empresa sua
  if (!payment || payment.companyId !== companyId) {
    throw new NotFoundException('Pagamento não encontrado');
  }

  // --- validação do que vem por referência ---------------------------------
  // Só um pagamento a um fornecedor muda de fornecedor (noutra contraparte o supplierId ignora-se)
  const supplierId = payment.partyType === 'supplier' ? dto.supplierId : undefined;
  if (supplierId) {
    const supplier = await companySupplierRepository.findById(supplierId);

    if (!supplier || supplier.companyId !== companyId) {
      throw new BadRequestException('O fornecedor não pertence a esta empresa');
    }
  }

  const assertAccount = async (bankAccountId: string, field: string) => {
    const account = await bankAccountRepository.findById(bankAccountId);

    if (!account || account.companyId !== companyId) {
      throw new BadRequestException(`A conta bancária de ${field} não pertence a esta empresa`);
    }

    // Como ao criar: na moeda do pagamento ou na da empresa, senão o saldo dela não se sabe
    if (account.currencyId !== payment.currencyId && account.currencyId !== company.currencyId) {
      throw new BadRequestException(
        `A conta bancária de ${field} não está na moeda do pagamento nem na da empresa`,
      );
    }
  };

  // O software: da empresa; sem software (o de antes ou o nulo que vem) a categoria sai
  if (
    dto.softwareId &&
    !(await companyPaymentRepository.findSoftware(companyId, dto.softwareId))
  ) {
    throw new BadRequestException('O software não pertence a esta empresa');
  }

  const softwareId =
    dto.softwareId === undefined ? payment.softwareId : dto.softwareId;

  if (!softwareId && dto.softwareCategory) {
    throw new BadRequestException(
      'A categoria de software só vai com o software',
    );
  }

  const softwareCategory = softwareId ? dto.softwareCategory : null;

  if (dto.fromBankAccountId) await assertAccount(dto.fromBankAccountId, 'origem');
  if (dto.toBankAccountId) await assertAccount(dto.toBankAccountId, 'destino');

  // --- o que muda de estado ------------------------------------------------
  const wasSettled = payment.status === 'completed';
  const willBeSettled = (dto.status ?? payment.status) === 'completed';

  const paymentDate = dto.paymentDate ? new Date(dto.paymentDate) : payment.paymentDate;

  // O fecho de períodos: nem o pagamento de um período fechado muda, nem outro passa para lá
  await companyRepository.assertPeriodOpen(companyId, [payment.paymentDate, paymentDate]);

  // --- a taxa para a moeda da empresa ---------------------------------------
  // Muda quando se escreve o valor do extrato, quando se volta à cotação do
  // dia, ou quando um pagamento à cotação do dia muda de dia. Um valor manual
  // fica como está mesmo que a data mude: é o que o banco cobrou.
  const sameCurrency = payment.currencyId === company.currencyId;

  if (sameCurrency && (dto.companyAmount !== undefined || dto.useMarketRate)) {
    throw new BadRequestException(
      'O pagamento já está na moeda da empresa — o valor nela é o próprio valor',
    );
  }

  if (dto.companyAmount !== undefined && dto.useMarketRate) {
    throw new BadRequestException(
      'Ou o valor na moeda da empresa, ou a cotação do dia — não os dois',
    );
  }

  const dateChanged = paymentDate.getTime() !== payment.paymentDate.getTime();
  const wantsMarket =
    dto.useMarketRate || (dateChanged && payment.rateSource === 'market');

  const rate =
    !sameCurrency && (dto.companyAmount !== undefined || wantsMarket)
      ? await resolvePaymentRate(
          payment.currencyId,
          company.currencyId,
          Number(payment.amount),
          paymentDate,
          dto.companyAmount,
          rateLookup,
        )
      : null;

  const oldRate = Number(payment.exchangeRate);
  const newRate = rate?.exchangeRate ?? oldRate;

  // Um pagamento que liquida faturas não muda de fornecedor nem de taxa: as alocações ficavam
  // a apontar para faturas de outro ou a passar o que o pagamento vale. Tiram-se primeiro.
  const changesSupplier = !!supplierId && supplierId !== payment.supplierId;
  if (
    (changesSupplier || newRate !== oldRate) &&
    (await companyPaymentRepository.countInvoiceAllocations(paymentId)) > 0
  ) {
    throw new ConflictException(
      'Este pagamento liquida faturas: tira as alocações antes de mudar o fornecedor ou a taxa',
    );
  }

  // Deixar de estar concluído desfaz o que a compra tinha deixado. As mesmas
  // travas do apagar: um ativo é uma ficha em que se trabalha, e stock que já
  // foi gasto não se pode tirar de baixo dos pés de quem o gastou (isto vê-se
  // com o stock trancado, no `stockGuard`). E desfaz o que o contava como pago,
  // como o apagar: a liquidação ou o payout do banco de horas, os ganhos e a
  // ligação da despesa pessoal (`planPaymentUnsettle`; 409 se não se pode).
  const unsettling = wasSettled && !willBeSettled;
  let unsettle: PaymentUnsettle | undefined;

  if (unsettling) {
    const assets = await assetRepository.findAllByPaymentId(paymentId);

    if (assets.length > 0) {
      const names = assets.map((asset) => `"${asset.name}"`).join(', ');

      throw new BadRequestException(
        `Esta compra abriu a ficha de ${names} — apaga o ativo antes de a tirar de concluída`,
      );
    }

    unsettle = planPaymentUnsettle(
      await companyPaymentRepository.findSettledLinks(paymentId),
      userId,
    );
  }

  // Passar a concluído é o momento em que a compra deixa rasto: é agora que se
  // conta o stock e se abrem as fichas, não quando o rascunho foi escrito. Não
  // refaz a liquidação nem o payout do banco de horas: isso faz-se lá.
  const effects =
    !wasSettled && willBeSettled
      ? await derivePaymentEffects(
          companyId,
          payment.paymentType,
          // Na moeda da empresa, à taxa com que o pagamento fica
          payment.items.map((line) => ({
            itemId: line.itemId,
            quantity: Number(line.quantity),
            unitPrice: Number(line.unitPrice) * newRate,
          })),
          companyItemRepository,
        )
      : null;

  // O stock que o pagamento mexe, visto com os itens trancados na transação que
  // grava: sai o dele (deixa de estar concluído), entra o novo (passa a
  // concluído, com o custo de uma venda ao médio desse dia) ou muda de dia
  const ownItemIds =
    unsettling || (wasSettled && willBeSettled && dateChanged)
      ? (await stockRepository.findAllByPaymentId(paymentId)).map(
          (movement) => movement.itemId,
        )
      : [];
  const addedItemIds =
    effects?.stockMovements.map((movement) => movement.itemId) ?? [];
  const stockPlan: PaymentStockPlan = {
    paymentId,
    removeOwn: unsettling,
    moveOwnTo:
      wasSettled && willBeSettled && dateChanged ? paymentDate : undefined,
    add: effects?.stockMovements,
    addAt: paymentDate,
    now: new Date(),
    items: effects?.stockItems,
    costMethod: toStockCostMethod(company.stockCostMethod),
  };
  const stockGuard =
    ownItemIds.length + addedItemIds.length > 0
      ? {
          itemIds: [...ownItemIds, ...addedItemIds],
          check: (movements: StockMovementWithItem[]) =>
            checkPaymentStock(movements, stockPlan),
        }
      : undefined;

  // Passar a concluído (de rascunho ou de cancelado) um período de salário: tem de continuar
  // por pagar, e o repositório confirma-o com o trinco do período
  const becameSettled = !wasSettled && willBeSettled;
  if (becameSettled && payment.memberId && payment.memberPayId) {
    const pay = await companyPaymentRepository.findMemberPay(payment.memberId, payment.memberPayId);
    if (!pay || pay.status !== 'accepted') {
      throw new BadRequestException('Este salário não está aceite pelo membro: não se pode pagar');
    }
  }

  const memberPeriod =
    becameSettled && payment.memberPayId && payment.memberPayPeriod
      ? { memberPayId: payment.memberPayId, period: payment.memberPayPeriod }
      : undefined;

  const updated = await companyPaymentRepository.updateWithEffects(paymentId, {
    memberPeriod,
    data: {
      description: dto.description,
      reference: dto.reference,
      paymentDate: dto.paymentDate ? paymentDate : undefined,
      status: dto.status,
      supplierId,
      fromBankAccountId: dto.fromBankAccountId,
      toBankAccountId: dto.toBankAccountId,
      exchangeRate: rate?.exchangeRate,
      rateSource: rate?.rateSource,
      softwareId: dto.softwareId,
      softwareCategory,
    },
    // Concluído antes e depois, com outra taxa: o stock e os ativos que a
    // compra criou acompanham
    rescale:
      wasSettled && willBeSettled && rate && oldRate > 0 && newRate !== oldRate
        ? newRate / oldRate
        : undefined,
    // Os movimentos aconteceram quando o pagamento aconteceu: mudar a data dele
    // sem mudar a deles deixava o stock a contar noutro dia
    occurredAt: dto.paymentDate ? paymentDate : undefined,
    // Deixou de estar concluído: o rasto sai, e o que o contava como pago também
    clearEffects: unsettling,
    unsettle,
    stockGuard,
    // Passou a concluído: o rasto entra
    effects,
    // Os ativos contam-se na moeda da empresa
    currencyId: company.currencyId,
    // O registo de alterações: `status` quando só muda o estado
    audit: (tx, after) =>
      companyRepository.recordAudit(
        {
          companyId,
          userId,
          entity: 'payment',
          entityId: paymentId,
          action: after.status !== payment.status ? 'status' : 'update',
          label: paymentAuditLabel(after),
          before: paymentAuditFields(payment),
          after: paymentAuditFields(after),
        },
        tx,
      ),
  });

  if (!updated) {
    throw new ConflictException('Esse período já está pago noutro pagamento');
  }

  return { payment: updated, becameSettled };
}

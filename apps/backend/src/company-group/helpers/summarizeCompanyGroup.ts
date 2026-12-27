import { BadRequestException } from '@nestjs/common';
import { assertCompanyAccess } from 'src/company/helpers/assertCompanyAccess';
import { PrismaCompanyRepository } from 'src/company/repositories/prisma/prisma-company-repository';
import {
  DEFAULT_PAYMENT_MONTHS,
  MAX_RANGE_MONTHS,
} from 'src/company-payment/dto/monthly-payments-query.dto';
import {
  ConversionNeed,
  Converter,
  ConvertibleCurrency,
} from 'src/currency/helpers/buildConverter';
import { isoDay } from 'src/utils/dates';
import { PrismaCompanyGroupRepository } from '../repositories/prisma/prisma-company-group-repository';
import { CompanyGroupQueryDto } from '../dto/company-group-query.dto';
import { consolidateGroup } from './consolidateGroup';

const monthStart = (month: string) => new Date(`${month}-01T00:00:00Z`);

/** Os meses do pedido ('YYYY-MM'): o `from`–`to` escolhido ou os últimos `months`. */
export function groupMonths(query: CompanyGroupQueryDto, now = new Date()) {
  const thisMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  let from: Date;
  let last: Date;
  if (query.from || query.to) {
    if (!query.from || !query.to)
      throw new BadRequestException('O intervalo precisa do início e do fim');
    from = monthStart(query.from);
    last = monthStart(query.to);
    if (last < from)
      throw new BadRequestException(
        'O fim do intervalo não pode ser antes do início',
      );
  } else {
    const months = query.months ?? DEFAULT_PAYMENT_MONTHS;
    from = new Date(
      Date.UTC(
        thisMonth.getUTCFullYear(),
        thisMonth.getUTCMonth() - (months - 1),
        1,
      ),
    );
    last = thisMonth;
  }
  const months: string[] = [];
  for (
    const cursor = new Date(from);
    cursor <= last;
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  ) {
    if (months.length >= MAX_RANGE_MONTHS)
      throw new BadRequestException(
        `O intervalo não pode passar de ${MAX_RANGE_MONTHS} meses`,
      );
    months.push(cursor.toISOString().slice(0, 7));
  }
  const until = new Date(
    Date.UTC(last.getUTCFullYear(), last.getUTCMonth() + 1, 0),
  );
  return { months, from, until };
}

const convertible = (currency: {
  id: string;
  shortCode: string;
  rate: number;
}): ConvertibleCurrency => ({
  id: currency.id,
  shortCode: currency.shortCode,
  rate: currency.rate,
});

/**
 * As contas do grupo de uma empresa-mãe: ela e as filiais, cada uma com as receitas e as
 * despesas de cada mês (os pagamentos concluídos, `amount × exchangeRate` na moeda dela)
 * passadas para a moeda da mãe pela cotação do dia de cada pagamento, e o total do grupo sem
 * os pagamentos entre empresas dele (`consolidateGroup`). Só entram as filiais que quem pede
 * pode ver (`payments.view` em cada uma); as outras contam-se em `hiddenCount`.
 */
export async function summarizeCompanyGroup(
  userId: string,
  companyId: string,
  query: CompanyGroupQueryDto,
  companyRepository: PrismaCompanyRepository,
  groupRepository: PrismaCompanyGroupRepository,
  converter: (
    target: ConvertibleCurrency | null,
    needs: ConversionNeed[],
  ) => Promise<Converter>,
) {
  await assertCompanyAccess(userId, companyId, companyRepository, {
    notYours: 'Não podes ver as contas de uma empresa que não é tua',
    permission: 'payments.view',
  });
  const parent = await groupRepository.findCompany(companyId);
  if (!parent) throw new BadRequestException('Empresa não encontrada');

  const children = await groupRepository.findChildren(companyId);
  const visible: typeof children = [];
  for (const child of children) {
    const allowed = await assertCompanyAccess(
      userId,
      child.id,
      companyRepository,
      {
        notYours: '',
        permission: 'payments.view',
      },
    ).then(
      () => true,
      () => false,
    );
    if (allowed) visible.push(child);
  }
  const companies = [parent, ...visible];

  const { months, from, until } = groupMonths(query);
  const rows = await groupRepository.findGroupPayments(
    companies.map((company) => company.id),
    from,
    until,
  );

  const currencyOf = new Map(
    companies.map((company) => [company.id, convertible(company.currency)]),
  );
  const payments = rows.map((row) => ({
    companyId: row.companyId,
    day: isoDay(row.paymentDate),
    paymentType: row.paymentType,
    value: Number(row.amount) * Number(row.exchangeRate),
    supplierName: row.supplier?.name ?? null,
    platformName: row.supplier?.platform?.name ?? null,
  }));

  const target = convertible(parent.currency);
  const convert = await converter(
    target,
    payments
      .filter((payment) => currencyOf.get(payment.companyId)!.id !== target.id)
      .map((payment) => ({
        currency: currencyOf.get(payment.companyId)!,
        day: payment.day,
      })),
  );

  const result = consolidateGroup(
    companies.map(({ id, name }) => ({ id, name })),
    months,
    payments,
    (value, id, day) => convert.convert(value, currencyOf.get(id)!, day),
  );

  return {
    currency: {
      id: parent.currency.id,
      shortCode: parent.currency.shortCode,
      symbol: parent.currency.symbol,
    },
    months: result.months,
    totals: result.totals,
    companies: result.companies.map((row) => {
      const company = companies.find((item) => item.id === row.id)!;
      return {
        ...row,
        name: company.name,
        slug: company.slug,
        isParent: company.id === parent.id,
        currency: {
          id: company.currency.id,
          shortCode: company.currency.shortCode,
        },
      };
    }),
    // As filiais que não se mostram por falta de permissão
    hiddenCount: children.length - visible.length,
    // Os dias convertidos pela cotação de referência (sem a do dia guardada)
    estimatedRates: convert.estimated(),
  };
}

import { CsvColumn } from 'src/common/csv/toCsv';
import {
  StockBalanceRow,
  StockMovementWithItem,
} from 'src/company-stock/repositories/company-stock-repository';
import { RatedEntry } from 'src/time-tracking/repositories/time-tracking-repository';
import { entryValue } from 'src/time-tracking/helpers/entryValue';
import { entryPayRate } from 'src/time-tracking/helpers/entryPayValue';
import { calculateDepreciation } from 'src/company-asset/helpers/calculateDepreciation';
import { PrismaCompanyExportRepository } from '../repositories/prisma-company-export-repository';

/**
 * As colunas de cada exportação. Os cabeçalhos ficam em português (é o CSV que a empresa leva ao
 * contabilista) e os valores crus: os estados e os tipos com o código da app, as datas em ISO e os
 * números com `.`.
 */
type PaymentRow = Awaited<
  ReturnType<PrismaCompanyExportRepository['findPayments']>
>[number];
type AssetRow = Awaited<
  ReturnType<PrismaCompanyExportRepository['findAssets']>
>[number];
type SupplierRow = Awaited<
  ReturnType<PrismaCompanyExportRepository['findSuppliers']>
>[number];

const round = (value: number, digits = 2) => Number(value.toFixed(digits));

export const paymentColumns = (
  companyCurrency: string,
): CsvColumn<PaymentRow>[] => [
  { header: 'Data', value: (p) => p.paymentDate, type: 'date' },
  { header: 'Tipo', value: (p) => p.paymentType },
  { header: 'Estado', value: (p) => p.status },
  { header: 'Referência', value: (p) => p.reference },
  { header: 'Contraparte', value: (p) => p.partyType },
  {
    header: 'Nome',
    value: (p) =>
      p.supplier?.name ?? p.member?.name ?? p.member?.user?.fullName ?? null,
  },
  { header: 'Descrição', value: (p) => p.description },
  { header: 'Valor', value: (p) => p.amount },
  { header: 'Moeda', value: (p) => p.currency.shortCode },
  {
    header: 'Impostos',
    value: (p) =>
      round(p.taxes.reduce((sum, tax) => sum + Number(tax.taxAmount), 0)),
  },
  { header: 'Taxa de câmbio', value: (p) => p.exchangeRate },
  { header: 'Origem da taxa', value: (p) => p.rateSource },
  {
    header: `Valor (${companyCurrency})`,
    value: (p) => round(Number(p.amount) * Number(p.exchangeRate)),
  },
  { header: 'Conta de origem', value: (p) => p.fromBankAccount?.name },
  { header: 'Conta de destino', value: (p) => p.toBankAccount?.name },
  { header: 'Software', value: (p) => p.software?.name },
  { header: 'Id', value: (p) => p.id },
];

export const stockBalanceColumns = (
  companyCurrency: string,
): CsvColumn<StockBalanceRow>[] => [
  { header: 'Item', value: (r) => r.itemName },
  { header: 'Unidade', value: (r) => r.stockUnit },
  { header: 'Quantidade', value: (r) => round(r.quantity, 3) },
  {
    header: `Custo médio (${companyCurrency})`,
    value: (r) => round(r.averageUnitCost, 4),
  },
  {
    header: `Valor (${companyCurrency})`,
    value: (r) => round(r.quantity * r.averageUnitCost),
  },
  { header: 'Movimentos', value: (r) => r.movements },
  { header: 'Último movimento', value: (r) => r.lastMovementAt, type: 'date' },
  { header: 'Id do item', value: (r) => r.itemId },
];

export const stockMovementColumns = (
  companyCurrency: string,
): CsvColumn<StockMovementWithItem>[] => [
  { header: 'Data', value: (m) => m.occurredAt, type: 'date' },
  { header: 'Item', value: (m) => m.item.name },
  { header: 'Unidade', value: (m) => m.item.stockUnit },
  { header: 'Tipo', value: (m) => m.type },
  { header: 'Quantidade', value: (m) => m.quantity },
  { header: `Custo unitário (${companyCurrency})`, value: (m) => m.unitCost },
  { header: 'Origem', value: (m) => m.sourceType },
  { header: 'Pagamento', value: (m) => m.paymentId },
  { header: 'Nota', value: (m) => m.note },
  { header: 'Id', value: (m) => m.id },
];

export const assetColumns: CsvColumn<
  AssetRow & ReturnType<typeof calculateDepreciation>
>[] = [
  { header: 'Nome', value: (a) => a.name },
  { header: 'Categoria', value: (a) => a.category },
  { header: 'Item', value: (a) => a.item?.name },
  { header: 'Estado', value: (a) => a.status },
  {
    header: 'Data de aquisição',
    value: (a) => a.acquisitionDate,
    type: 'date',
  },
  { header: 'Valor de aquisição', value: (a) => a.acquisitionValue },
  { header: 'Moeda', value: (a) => a.currency.shortCode },
  { header: 'Taxa de amortização (%)', value: (a) => a.depreciationRate },
  { header: 'Valor residual', value: (a) => a.residualValue },
  { header: 'Amortização acumulada', value: (a) => a.accumulatedDepreciation },
  { header: 'Valor líquido', value: (a) => a.netBookValue },
  { header: 'Vida útil (horas)', value: (a) => a.usefulLifeHours },
  { header: 'Data de saída', value: (a) => a.disposedAt, type: 'date' },
  { header: 'Valor de saída', value: (a) => a.disposalValue },
  { header: 'Resultado da saída', value: (a) => a.disposalResult },
  { header: 'Pagamento', value: (a) => a.paymentId },
  { header: 'Id', value: (a) => a.id },
];

export const supplierColumns: CsvColumn<SupplierRow>[] = [
  { header: 'Nome', value: (s) => s.name },
  { header: 'Nome alternativo', value: (s) => s.alias },
  { header: 'Tipo', value: (s) => s.type },
  { header: 'Grupo', value: (s) => s.group?.name },
  { header: 'NIF', value: (s) => s.taxNumber },
  { header: 'Email', value: (s) => s.email },
  { header: 'Contacto', value: (s) => s.contact },
  { header: 'Site', value: (s) => s.website },
  { header: 'Código postal', value: (s) => s.postalCode },
  { header: 'Cidade', value: (s) => s.city },
  { header: 'País', value: (s) => s.country?.name },
  { header: 'Moeda', value: (s) => s.currency?.shortCode },
  { header: 'Pagamento', value: (s) => s.paymentMethod },
  { header: 'Ativo', value: (s) => s.isActive },
  { header: 'Criado em', value: (s) => s.createdAt },
];

export const timeEntryColumns: CsvColumn<RatedEntry>[] = [
  { header: 'Início', value: (e) => e.start },
  { header: 'Fim', value: (e) => e.end },
  { header: 'Horas', value: (e) => round(e.seconds / 3600, 4) },
  { header: 'Descrição', value: (e) => e.description },
  { header: 'Cliente', value: (e) => e.client?.name },
  { header: 'Projeto', value: (e) => e.project?.name },
  { header: 'Pessoa', value: (e) => e.person?.name },
  { header: 'Faturável', value: (e) => entryValue(e).rate > 0 },
  { header: 'Preço por hora', value: (e) => entryValue(e).rate },
  { header: 'Valor', value: (e) => round(entryValue(e).amount) },
  {
    header: 'Horas pagas pelo cliente',
    value: (e) => round(entryValue(e).paidSeconds / 3600, 4),
  },
  { header: 'Por receber', value: (e) => round(entryValue(e).unpaidAmount) },
  {
    header: 'Horas pagas à pessoa',
    value: (e) => round(Math.min(e.payoutSeconds, e.seconds) / 3600, 4),
  },
  { header: 'Preço por hora da pessoa', value: (e) => entryPayRate(e) },
  { header: 'Id', value: (e) => e.id },
];

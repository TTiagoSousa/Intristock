import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { useMonthlyPayments } from '../../../../Hooks/Companies/useMonthlyPayments';
import { useTimePending } from '../../../../Hooks/Companies/useTimeTracking';
import { useInvoiceSummary } from '../../../../Hooks/Companies/useCompanyInvoices';
import { localMonth } from '../../../../utils/dates';

// Os meses que se pedem: os 12 últimos chegam para o ano em curso e o mês anterior
const FILTERS = { months: 12, future: 0, from: '', to: '', supplierId: '', supplierGroupId: '', includeDrafts: false };

interface Company_Finance_Cards_Props {
  company: { id: string; slug: string; currency: { shortCode: string } };
}

// A soma por moeda do pendente do banco de horas («120,00 € + 40,00 $»)
const byCurrency = (rows: { netAmount: number; currency: { shortCode: string } | null }[]) => {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const code = row.currency?.shortCode ?? '';
    sums.set(code, (sums.get(code) ?? 0) + row.netAmount);
  }
  return [...sums];
};

/**
 * As contas da empresa na visão geral: o que entrou e saiu este mês (na moeda da empresa, dos
 * pagamentos concluídos), o líquido do mês e do ano, e o que está pendente — o que os clientes do
 * banco de horas devem e o que falta pagar (salários e recibos do mês e as horas às pessoas). Cada
 * cartão só aparece a quem tem a permissão do que mostra.
 */
const Company_Finance_Cards = ({ company }: Company_Finance_Cards_Props) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { can } = useCompany();
  const { formatIn, formatMaybeIn } = useCurrencyFormat();
  const canPayments = can('payments.view');
  const { data: months } = useMonthlyPayments(canPayments ? company.id : undefined, FILTERS);
  const { data: pending } = useTimePending(can('timesheet.view') ? company.id : undefined);
  const { data: invoices } = useInvoiceSummary(can('invoices.view') ? company.id : undefined);
  if (!canPayments && !pending && !invoices) return null;

  const code = company.currency.shortCode;
  const money = (value: number) => formatIn(value, code);
  const thisMonth = localMonth();
  const current = months?.find((row) => row.month === thisMonth);
  const previous = months?.filter((row) => row.month < thisMonth).at(-1);
  const year = (months ?? []).filter((row) => row.month.slice(0, 4) === thisMonth.slice(0, 4));
  const yearNet = year.reduce((sum, row) => sum + row.receive - row.pay, 0);
  const net = current ? current.receive - current.pay : 0;
  const change = (now: number, before: number | undefined) =>
    before === undefined ? '' : t('companyFinance.vsPrevious', { amount: money(now - before) });
  const receivable = byCurrency(pending?.receivables ?? []);
  // O que falta pagar: os salários e recibos verdes do mês (na moeda da empresa) e as horas às pessoas
  const payable = byCurrency([
    ...(current && current.plannedPay > 0 ? [{ netAmount: current.plannedPay, currency: { shortCode: code } }] : []),
    ...(pending?.payables ?? []),
  ]);
  const joined = (parts: [string, number][]) =>
    parts.length ? parts.map(([currency, value]) => formatMaybeIn(value, currency)).join(' + ') : money(0);
  const toPayments = () => navigate(`/Companies/${company.slug}/compras/pagamentos`);

  return (
    <div className="Grid Auto_190 Company_Finance">
      {canPayments && (
        <>
          <button type="button" className="Card Tile Company_Finance_Tile" onClick={toPayments}>
            <span className="Eyebrow">{t('companyFinance.income')}</span>
            <span className="Tile_Value">{current ? money(current.receive) : '—'}</span>
            <span className="Tile_Foot">{current ? change(current.receive, previous?.receive) : ''}</span>
          </button>
          <button type="button" className="Card Tile Company_Finance_Tile" onClick={toPayments}>
            <span className="Eyebrow">{t('companyFinance.expenses')}</span>
            <span className="Tile_Value">{current ? money(current.pay) : '—'}</span>
            <span className="Tile_Foot">{current ? change(current.pay, previous?.pay) : ''}</span>
          </button>
          <div className="Card Tile">
            <span className="Eyebrow">{t('companyFinance.net')}</span>
            <span className={`Tile_Value ${net < 0 ? 'Company_Finance_Loss' : ''}`}>{months ? money(net) : '—'}</span>
            <span className="Tile_Foot">
              {previous ? change(net, previous.receive - previous.pay) : ''}
            </span>
          </div>
          <div className="Card Tile">
            <span className="Eyebrow">{t('companyFinance.netYear', { year: thisMonth.slice(0, 4) })}</span>
            <span className={`Tile_Value ${yearNet < 0 ? 'Company_Finance_Loss' : ''}`}>{months ? money(yearNet) : '—'}</span>
            <span className="Tile_Foot">{t('companyFinance.netYearFoot', { count: year.length })}</span>
          </div>
        </>
      )}
      {pending && (
        <div className="Card Tile">
          <span className="Eyebrow">{t('companyFinance.toReceive')}</span>
          <span className="Tile_Value">{joined(receivable)}</span>
          <span className="Tile_Foot">{t('companyFinance.toReceiveFoot', { count: pending.receivables.length })}</span>
        </div>
      )}
      {(pending || canPayments) && (
        <div className="Card Tile">
          <span className="Eyebrow">{t('companyFinance.toPay')}</span>
          <span className="Tile_Value">{joined(payable)}</span>
          <span className="Tile_Foot">{t('companyFinance.toPayFoot')}</span>
        </div>
      )}
      {invoices && (
        <button
          type="button"
          className="Card Tile Company_Finance_Tile"
          onClick={() => navigate(`/Companies/${company.slug}/compras/faturas`)}
        >
          <span className="Eyebrow">{t('companyFinance.overdueInvoices')}</span>
          <span className={`Tile_Value ${invoices.payable.overdue > 0 ? 'Company_Finance_Loss' : ''}`}>
            {formatIn(invoices.payable.overdue, invoices.currency)}
          </span>
          <span className="Tile_Foot">
            {t('companyFinance.overdueInvoicesFoot', {
              count: invoices.payable.overdueCount,
              receivable: formatIn(invoices.receivable.overdue, invoices.currency),
            })}
          </span>
        </button>
      )}
    </div>
  );
};

export default Company_Finance_Cards;

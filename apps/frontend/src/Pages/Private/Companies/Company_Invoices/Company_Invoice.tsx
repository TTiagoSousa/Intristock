import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCurrency } from '../../../../Contexts/Currency_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useCompanyItemOptions, useCompanySupplierOptions } from '../../../../Hooks/Companies/useCompanyOptions';
import { useTaxes } from '../../../../Hooks/Companies/useTaxes';
import type { Company } from '../../../../Hooks/Companies/useCompanies';
import {
  INVOICE_DIRECTIONS,
  invoiceApi,
  useCompanyInvoice,
  type Company_Invoice_Detail,
  type Invoice_Direction,
  type Invoice_Payload,
} from '../../../../Hooks/Companies/useCompanyInvoices';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Documents_Card from '../../../../Components/Documents_Card/Documents_Card';
import Audit_History from '../Company_Audit/Audit_History';
import { formatDateOnly, localToday } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import * as Icon from '../../../../Imports/icons';
import Invoice_Status_Pill from './Invoice_Status_Pill';
import Invoice_Lines_Field from './Invoice_Lines_Field';
import Invoice_Allocate_Popover from './Invoice_Allocate_Popover';
import {
  emptyInvoiceLine,
  invoiceLineAmounts,
  invoiceTotals,
  parseAmount,
  type Invoice_Line_Draft,
} from './invoiceMath';
import '../../../../Components/Record_Page/Record_Page.scss';
import './Company_Invoices.scss';

/**
 * A página de uma fatura, ao jeito do ERPNext (a largura toda, as secções umas por baixo das
 * outras, o Guardar em cima): `faturas/nova` cria, `faturas/:invoiceId` abre. O que se lê espera
 * pela fatura; o formulário nasce com os valores dela (remonta ao mudar de fatura).
 */
const Company_Invoice = () => {
  const { slug, invoiceId } = useParams();
  const { t } = useTranslation();
  const { company, loading: loadingCompany } = useCompany();
  const isNew = !invoiceId || invoiceId === 'nova';
  const { data, error, reload } = useCompanyInvoice(company?.id, isNew ? undefined : invoiceId);

  useBreadcrumbSegmentLabel(slug, company?.name);
  useBreadcrumbSegmentLabel(invoiceId, isNew ? t('invoices.newTitle') : data?.number);

  if (loadingCompany || !company || (!isNew && !data)) {
    return (
      <div className="Company_Invoice">
        <span className="Empty_Message">
          {!loadingCompany && !company ? t('companies.notFound') : (error ?? t('common.loading'))}
        </span>
      </div>
    );
  }

  // `key`: abrir outra fatura (ou voltar a ler esta depois de gravar) parte do que ela é agora
  return (
    <Invoice_Form
      key={data ? `${data.id}|${data.status}|${data.paidAmount}|${data.number}|${data.totalAmount}` : 'new'}
      company={company}
      invoice={isNew ? null : data}
      reload={reload}
    />
  );
};

interface Invoice_Form_Props {
  company: Company;
  invoice: Company_Invoice_Detail | null;
  reload: () => void;
}

const toDraftLines = (invoice: Company_Invoice_Detail | null): Invoice_Line_Draft[] =>
  invoice && invoice.lines.length > 0
    ? invoice.lines.map((line) => ({
        ...emptyInvoiceLine(),
        itemId: line.itemId ?? '',
        description: line.description,
        quantity: String(line.quantity),
        unitPrice: String(line.unitPrice),
        taxId: line.taxId ?? '',
      }))
    : [emptyInvoiceLine()];

const Invoice_Form = ({ company, invoice, reload }: Invoice_Form_Props) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { can } = useCompany();
  const { setAlert } = useAlert();
  const { currencies } = useCurrency();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const { suppliers } = useCompanySupplierOptions(company.id);
  const { items } = useCompanyItemOptions(company.id);
  const { taxes } = useTaxes(company.countryId);
  const listPath = `/Companies/${company.slug}/compras/faturas`;

  const [direction, setDirection] = useState<Invoice_Direction>(invoice?.direction ?? 'payable');
  const [supplierId, setSupplierId] = useState(invoice?.supplierId ?? '');
  const [number, setNumber] = useState(invoice?.number ?? '');
  const [issueDate, setIssueDate] = useState(invoice?.issueDate.slice(0, 10) ?? localToday());
  const [dueDate, setDueDate] = useState(invoice?.dueDate?.slice(0, 10) ?? '');
  const [currencyId, setCurrencyId] = useState(invoice?.currencyId ?? company.currencyId);
  const [status, setStatus] = useState<'draft' | 'open'>(invoice?.status === 'draft' ? 'draft' : 'open');
  const [notes, setNotes] = useState(invoice?.notes ?? '');
  const [lines, setLines] = useState<Invoice_Line_Draft[]>(() => toDraftLines(invoice));
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<'cancel' | 'delete' | null>(null);
  const [allocating, setAllocating] = useState(false);
  const [unallocating, setUnallocating] = useState<string | null>(null);

  const cancelled = invoice?.status === 'cancelled';
  const hasPayments = (invoice?.payments.length ?? 0) > 0;
  const readOnly = cancelled || !can(invoice ? 'invoices.edit' : 'invoices.create');
  // Com pagamentos, a direção, o fornecedor, a moeda e as linhas já não mudam
  const locked = readOnly || hasPayments;
  const currency = currencies.find((option) => option.id === currencyId) ?? company.currency;
  const money = (value: number) => formatIn(value, currency);
  const totals = invoiceTotals(
    lines.map((line) =>
      invoiceLineAmounts(
        parseAmount(line.quantity),
        parseAmount(line.unitPrice),
        taxes.find((tax) => tax.id === line.taxId)?.rate ?? 0,
      ),
    ),
  );

  const fail = (reason: unknown) => setAlert({ open: true, message: getErrorMessage(reason), type: 'error' });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (readOnly) return;
    if (!supplierId || !number.trim() || !issueDate) {
      setAlert({ open: true, message: t('invoices.requiredFields'), type: 'error' });
      return;
    }
    const linePayload = lines.map((line) => ({
      ...(line.itemId ? { itemId: line.itemId } : {}),
      description: line.description.trim(),
      quantity: parseAmount(line.quantity),
      unitPrice: parseAmount(line.unitPrice),
      ...(line.taxId ? { taxId: line.taxId } : {}),
    }));
    if (!locked && linePayload.some((line) => !line.description || !(line.quantity >= 0) || !(line.unitPrice >= 0))) {
      setAlert({ open: true, message: t('invoices.linesInvalid'), type: 'error' });
      return;
    }

    const payload: Partial<Invoice_Payload> = {
      number: number.trim(),
      issueDate,
      dueDate: dueDate || null,
      notes: notes.trim() || null,
      ...(invoice && invoice.status !== 'draft' && invoice.status !== 'open' ? {} : { status }),
      ...(locked ? {} : { direction, supplierId, currencyId, lines: linePayload }),
    };

    setSaving(true);
    try {
      if (invoice) {
        await invoiceApi.update(company.id, invoice.id, payload);
        setAlert({ open: true, message: t('invoices.saved'), type: 'success' });
        reload();
      } else {
        const created = await invoiceApi.create(company.id, payload as Invoice_Payload);
        setAlert({ open: true, message: t('invoices.created'), type: 'success' });
        navigate(`${listPath}/${created.id}`, { replace: true });
      }
    } catch (reason) {
      fail(reason);
    } finally {
      setSaving(false);
    }
  };

  const runConfirm = async () => {
    if (!invoice || !confirm) return;
    try {
      if (confirm === 'delete') {
        await invoiceApi.remove(company.id, invoice.id);
        setAlert({ open: true, message: t('invoices.deleted'), type: 'success' });
        navigate(listPath);
        return;
      }
      await invoiceApi.cancel(company.id, invoice.id);
      setAlert({ open: true, message: t('invoices.cancelledDone'), type: 'success' });
      setConfirm(null);
      reload();
    } catch (reason) {
      fail(reason);
    }
  };

  const allocate = async (paymentId: string, amount: number) => {
    if (!invoice) return;
    setSaving(true);
    try {
      await invoiceApi.allocate(company.id, invoice.id, paymentId, amount);
      setAllocating(false);
      reload();
    } catch (reason) {
      fail(reason);
    } finally {
      setSaving(false);
    }
  };

  const unallocate = async () => {
    if (!invoice || !unallocating) return;
    try {
      await invoiceApi.unallocate(company.id, invoice.id, unallocating);
      setUnallocating(null);
      reload();
    } catch (reason) {
      fail(reason);
    }
  };

  const supplierOptions = suppliers.map((supplier) => ({ value: supplier.id, label: supplier.name }));
  const canSettle = invoice && (invoice.status === 'open' || invoice.status === 'partial') && can('invoices.edit');

  return (
    <div className="Company_Invoice">
      <form className="Form_Page Record_Page" onSubmit={submit}>
        <div className="Record_Page_Head">
          <div className="Record_Page_Title">
            <h1>{invoice ? invoice.number : t('invoices.newTitle')}</h1>
            {invoice ? (
              <Invoice_Status_Pill status={invoice.status} overdue={invoice.overdue} />
            ) : (
              <span className="Record_Page_Unsaved">{t('common.notSaved')}</span>
            )}
          </div>
          <div className="Record_Page_Actions">
            {invoice && !cancelled && !hasPayments && can('invoices.edit') && (
              <Simple_Button
                text={t('invoices.cancelInvoice')}
                variant="Quiet"
                small
                auto
                onClick={() => setConfirm('cancel')}
              />
            )}
            {invoice && !hasPayments && can('invoices.delete') && (
              <Simple_Button
                text={t('common.delete')}
                variant="Danger"
                small
                auto
                onClick={() => setConfirm('delete')}
              />
            )}
            <Simple_Button
              text={readOnly ? t('common.back') : t('common.cancel')}
              variant="Ghost"
              small
              auto
              onClick={() => navigate(listPath)}
            />
            {!readOnly && <Simple_Button type="submit" text={t('common.save')} disabled={saving} small auto />}
          </div>
        </div>

        <div className="Record_Page_Main">
          <section className="Record_Section">
            <h2 className="Record_Section_Title">{t('invoices.sectionInvoice')}</h2>
            <fieldset className="Form_Page_Body Record_Fieldset" disabled={readOnly}>
              <div className="Form_Field">
                <label htmlFor="invoice-direction">{t('invoices.direction')} *</label>
                <Global_Dropdown
                  id="invoice-direction"
                  value={direction}
                  disabled={locked}
                  onChange={(value) => setDirection(value as Invoice_Direction)}
                  options={INVOICE_DIRECTIONS.map((value) => ({ value, label: t(`invoices.direction_${value}`) }))}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor="invoice-supplier">
                  {t(direction === 'receivable' ? 'invoices.client' : 'invoices.supplier')} *
                </label>
                <Global_Dropdown
                  id="invoice-supplier"
                  value={supplierId}
                  searchable
                  disabled={locked}
                  placeholder={t('invoices.supplierPlaceholder')}
                  onChange={(value) => {
                    setSupplierId(String(value));
                    // Uma fatura nova nasce na moeda em que o fornecedor fatura
                    const chosen = suppliers.find((supplier) => supplier.id === value);
                    if (!invoice && chosen?.currency) setCurrencyId(chosen.currency.id);
                  }}
                  options={supplierOptions}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor="invoice-number">{t('invoices.number')} *</label>
                <Global_Input
                  id="invoice-number"
                  value={number}
                  maxLength={80}
                  placeholder={t('invoices.numberPlaceholder')}
                  onChange={(event) => setNumber(event.target.value)}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor="invoice-currency">{t('invoices.currency')}</label>
                <Global_Dropdown
                  id="invoice-currency"
                  value={currencyId}
                  searchable
                  disabled={locked}
                  onChange={(value) => setCurrencyId(String(value))}
                  options={currencies.map((option) => ({
                    value: option.id,
                    label: `${option.shortCode} · ${option.name}`,
                  }))}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor="invoice-issue">{t('invoices.issueDate')} *</label>
                <Global_Input
                  id="invoice-issue"
                  type="date"
                  value={issueDate}
                  onChange={(event) => setIssueDate(event.target.value)}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor="invoice-due">{t('invoices.dueDate')}</label>
                <Global_Input
                  id="invoice-due"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </div>
              {(!invoice || invoice.status === 'draft' || invoice.status === 'open') && (
                <div className="Form_Field">
                  <label htmlFor="invoice-status">{t('invoices.status')}</label>
                  <Global_Dropdown
                    id="invoice-status"
                    value={status}
                    disabled={hasPayments}
                    onChange={(value) => setStatus(value as 'draft' | 'open')}
                    options={[
                      { value: 'open', label: t('invoices.status_open') },
                      { value: 'draft', label: t('invoices.status_draft') },
                    ]}
                  />
                  <span className="Field_Hint">{t('invoices.statusHint')}</span>
                </div>
              )}
              <div className="Form_Field Full_Width">
                <label htmlFor="invoice-notes">{t('invoices.notes')}</label>
                <textarea
                  id="invoice-notes"
                  className="Form_Textarea"
                  rows={3}
                  value={notes}
                  maxLength={2000}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </fieldset>
          </section>

          <section className="Record_Section">
            <h2 className="Record_Section_Title">{t('invoices.sectionLines')}</h2>
            <div className="Form_Page_Body">
              {hasPayments && !readOnly && <span className="Invoice_Locked_Hint">{t('invoices.lockedHint')}</span>}
              <Invoice_Lines_Field
                lines={lines}
                onChange={setLines}
                items={items}
                taxes={taxes}
                disabled={locked}
                money={money}
              />
              <div className="Invoice_Totals">
                <div className="Invoice_Total_Row">
                  <span>{t('invoices.net')}</span>
                  <span>{money(totals.netAmount)}</span>
                </div>
                <div className="Invoice_Total_Row">
                  <span>{t('invoices.tax')}</span>
                  <span>{money(totals.taxAmount)}</span>
                </div>
                <div className="Invoice_Total_Row Strong">
                  <span>{t('invoices.total')}</span>
                  <span>{money(totals.totalAmount)}</span>
                </div>
                {invoice && (
                  <>
                    <div className="Invoice_Total_Row">
                      <span>{t('invoices.paid')}</span>
                      <span>{money(invoice.paidAmount)}</span>
                    </div>
                    <div className="Invoice_Total_Row Strong">
                      <span>{t('invoices.outstanding')}</span>
                      <span>{money(invoice.outstanding)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {invoice && (
            <section className="Record_Section">
              <h2 className="Record_Section_Title">{t('invoices.sectionPayments')}</h2>
              <div className="Form_Page_Body">
                <div className="Invoice_Payments">
                  {invoice.payments.length === 0 ? (
                    <span className="Field_Hint">{t('invoices.noPayments')}</span>
                  ) : (
                    <div className="Page_Table_Scroll">
                      <table className="Page_Table">
                        <thead>
                          <tr>
                            <th>{t('invoices.paymentDate')}</th>
                            <th>{t('invoices.paymentReference')}</th>
                            <th className="Right">{t('invoices.paymentAmount')}</th>
                            <th className="Right">{t('invoices.allocated')}</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {invoice.payments.map((allocation) => (
                            <tr key={allocation.id}>
                              <td className="Numeric Left">{formatDateOnly(allocation.payment.paymentDate, locale)}</td>
                              <td>{allocation.payment.reference || allocation.payment.description || '—'}</td>
                              <td className="Numeric">
                                {formatIn(allocation.payment.amount, allocation.payment.currency)}
                              </td>
                              <td className="Numeric">{formatIn(allocation.amount, invoice.currency)}</td>
                              <td className="Right">
                                {can('invoices.edit') && (
                                  <button
                                    type="button"
                                    className="Row_Action Danger"
                                    title={t('invoices.unallocate')}
                                    aria-label={t('invoices.unallocate')}
                                    onClick={() => setUnallocating(allocation.id)}
                                  >
                                    <Icon.Trash />
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {canSettle && (
                    <div className="Invoice_Lines_Add">
                      <Simple_Button
                        text={t('invoices.addPayment')}
                        variant="Ghost"
                        small
                        auto
                        onClick={() => setAllocating(true)}
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      </form>

      {invoice && (
        <Documents_Card
          companyId={company.id}
          entityType="invoice"
          entityId={invoice.id}
          canEdit={can('invoices.edit')}
          canDelete={can('invoices.edit')}
        />
      )}
      {invoice && <Audit_History companyId={company.id} entityType="invoice" entityId={invoice.id} />}

      {allocating && invoice && (
        <Invoice_Allocate_Popover
          companyId={company.id}
          companyCurrencyId={company.currencyId}
          invoice={invoice}
          saving={saving}
          onClose={() => setAllocating(false)}
          onConfirm={allocate}
        />
      )}

      {confirm && invoice && (
        <Confirm_Popover
          title={t(confirm === 'delete' ? 'invoices.deleteTitle' : 'invoices.cancelTitle')}
          subtitle={invoice.number}
          message={t(confirm === 'delete' ? 'invoices.deleteMessage' : 'invoices.cancelMessage')}
          confirmText={t(confirm === 'delete' ? 'common.delete' : 'invoices.cancelInvoice')}
          onClose={() => setConfirm(null)}
          onConfirm={runConfirm}
        />
      )}

      {unallocating && invoice && (
        <Confirm_Popover
          title={t('invoices.unallocateTitle')}
          subtitle={invoice.number}
          message={t('invoices.unallocateMessage')}
          confirmText={t('invoices.unallocate')}
          onClose={() => setUnallocating(null)}
          onConfirm={unallocate}
        />
      )}
    </div>
  );
};

export default Company_Invoice;

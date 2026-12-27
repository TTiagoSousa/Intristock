import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import type { Tax } from '../../../../Hooks/Companies/useTaxes';
import * as Icon from '../../../../Imports/icons';
import { emptyInvoiceLine, invoiceLineAmounts, parseAmount, type Invoice_Line_Draft } from './invoiceMath';

interface Invoice_Lines_Field_Props {
  lines: Invoice_Line_Draft[];
  onChange: (lines: Invoice_Line_Draft[]) => void;
  items: { id: string; name: string }[];
  taxes: Tax[];
  disabled: boolean;
  money: (value: number) => string;
}

/**
 * As linhas de uma fatura: o item (opcional; escolhê-lo põe o nome na descrição), a descrição, a
 * quantidade, o preço sem imposto e o imposto do catálogo. O total de cada linha mostra-se já,
 * com as contas do backend (`invoiceLineAmounts`).
 */
const Invoice_Lines_Field = ({ lines, onChange, items, taxes, disabled, money }: Invoice_Lines_Field_Props) => {
  const { t } = useTranslation();
  const update = (key: string, patch: Partial<Invoice_Line_Draft>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  const activeTaxes = taxes.filter((tax) => tax.isActive);

  return (
    <div className="Invoice_Lines">
      <div className="Page_Table_Scroll">
        <table className="Page_Table">
          <thead>
            <tr>
              <th>{t('invoices.lineItem')}</th>
              <th>{t('invoices.lineDescription')}</th>
              <th className="Invoice_Line_Qty Right">{t('invoices.lineQuantity')}</th>
              <th className="Invoice_Line_Price Right">{t('invoices.lineUnitPrice')}</th>
              <th className="Invoice_Line_Tax">{t('invoices.lineTax')}</th>
              <th className="Invoice_Line_Total Right">{t('invoices.lineTotal')}</th>
              <th className="Invoice_Line_Remove" />
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => {
              const rate = taxes.find((tax) => tax.id === line.taxId)?.rate ?? 0;
              const amounts = invoiceLineAmounts(parseAmount(line.quantity), parseAmount(line.unitPrice), rate);
              return (
                <tr key={line.key}>
                  <td>
                    <Global_Dropdown
                      id={`invoice-line-item-${index}`}
                      value={line.itemId}
                      searchable
                      disabled={disabled}
                      onChange={(value) => {
                        const item = items.find((option) => option.id === value);
                        update(line.key, {
                          itemId: String(value),
                          description: line.description || item?.name || '',
                        });
                      }}
                      options={[
                        { value: '', label: t('invoices.lineNoItem') },
                        ...items.map((item) => ({ value: item.id, label: item.name })),
                      ]}
                    />
                  </td>
                  <td>
                    <Global_Input
                      ariaLabel={t('invoices.lineDescription')}
                      value={line.description}
                      disabled={disabled}
                      maxLength={300}
                      onChange={(event) => update(line.key, { description: event.target.value })}
                    />
                  </td>
                  <td>
                    <Global_Input
                      ariaLabel={t('invoices.lineQuantity')}
                      value={line.quantity}
                      inputMode="decimal"
                      disabled={disabled}
                      onChange={(event) => update(line.key, { quantity: event.target.value })}
                    />
                  </td>
                  <td>
                    <Global_Input
                      ariaLabel={t('invoices.lineUnitPrice')}
                      value={line.unitPrice}
                      inputMode="decimal"
                      placeholder="0.00"
                      disabled={disabled}
                      onChange={(event) => update(line.key, { unitPrice: event.target.value })}
                    />
                  </td>
                  <td>
                    <Global_Dropdown
                      id={`invoice-line-tax-${index}`}
                      value={line.taxId}
                      searchable
                      disabled={disabled}
                      onChange={(value) => update(line.key, { taxId: String(value) })}
                      options={[
                        { value: '', label: t('invoices.lineNoTax') },
                        ...activeTaxes.map((tax) => ({ value: tax.id, label: `${tax.name} · ${tax.rate}%` })),
                      ]}
                    />
                  </td>
                  <td className="Numeric">{money(amounts.totalAmount)}</td>
                  <td>
                    {!disabled && lines.length > 1 && (
                      <button
                        type="button"
                        className="Row_Action Danger"
                        title={t('invoices.lineRemove')}
                        aria-label={t('invoices.lineRemove')}
                        onClick={() => onChange(lines.filter((other) => other.key !== line.key))}
                      >
                        <Icon.Trash />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!disabled && (
        <div className="Invoice_Lines_Add">
          <Simple_Button
            text={t('invoices.lineAdd')}
            variant="Ghost"
            small
            auto
            onClick={() => onChange([...lines, emptyInvoiceLine()])}
          />
        </div>
      )}
    </div>
  );
};

export default Invoice_Lines_Field;

import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { usePaymentInvoices } from '../../../../Hooks/Companies/useCompanyInvoices';
import Invoice_Status_Pill from '../Company_Invoices/Invoice_Status_Pill';
import '../Company_Invoices/Company_Invoices.scss';

/** As faturas que um pagamento liquida (no detalhe dele), cada uma abre a página dela. */
const Payment_Invoices_Section = ({ companyId, paymentId }: { companyId: string; paymentId: string }) => {
  const { t } = useTranslation();
  const { slug } = useParams();
  const navigate = useNavigate();
  const { can } = useCompany();
  const { formatIn } = useCurrencyFormat();
  const { data } = usePaymentInvoices(can('invoices.view') ? companyId : undefined, paymentId);
  if (!data || data.length === 0) return null;

  return (
    <div className="Detail_Section">
      <span className="Detail_Section_Title">{t('invoices.paymentSection')}</span>
      <div className="Table_Wrap">
        <table className="Table">
          <thead>
            <tr>
              <th>{t('invoices.number')}</th>
              <th>{t('invoices.status')}</th>
              <th className="Right">{t('invoices.total')}</th>
              <th className="Right">{t('invoices.allocated')}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((allocation) => (
              <tr
                key={allocation.id}
                className="Invoice_Row"
                onClick={() => navigate(`/Companies/${slug}/compras/faturas/${allocation.invoice.id}`)}
              >
                <td>{allocation.invoice.number}</td>
                <td>
                  <Invoice_Status_Pill status={allocation.invoice.status} />
                </td>
                <td className="Num Right">{formatIn(allocation.invoice.totalAmount, allocation.invoice.currency)}</td>
                <td className="Num Right">{formatIn(allocation.amount, allocation.invoice.currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Payment_Invoices_Section;

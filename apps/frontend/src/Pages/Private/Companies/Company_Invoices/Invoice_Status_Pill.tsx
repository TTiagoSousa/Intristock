import { useTranslation } from 'react-i18next';
import type { Invoice_Status } from '../../../../Hooks/Companies/useCompanyInvoices';

// O tom de cada estado: rascunho neutro, emitida azul, paga em parte a amarelo, paga verde, cancelada vermelha
const TONE: Record<Invoice_Status, string> = {
  draft: 'Gold',
  open: 'Info',
  partial: 'Warn',
  paid: 'Ok',
  cancelled: 'Bad',
};

/** O estado de uma fatura e, ao lado, «Em atraso» quando venceu e ainda falta pagar. */
const Invoice_Status_Pill = ({ status, overdue = false }: { status: Invoice_Status; overdue?: boolean }) => {
  const { t } = useTranslation();
  return (
    <span className="Invoice_Pills">
      <span className={`Pill ${TONE[status]}`}>{t(`invoices.status_${status}`)}</span>
      {overdue && <span className="Pill Bad">{t('invoices.overdue')}</span>}
    </span>
  );
};

export default Invoice_Status_Pill;

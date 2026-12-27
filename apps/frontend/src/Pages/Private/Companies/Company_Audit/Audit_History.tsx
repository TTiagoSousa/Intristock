import { useTranslation } from 'react-i18next';
import { useCompanyAudit } from '../../../../Hooks/Companies/useCompanyAudit';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import Audit_Event_Row from './Audit_Event_Row';
import { useAuditFormatters } from './useAuditFormatters';
import './Company_Audit.scss';

interface Audit_History_Props {
  companyId: string;
  // O tipo do registo (`payment`, `supplier`…) e o id dele
  entityType: string;
  entityId: string;
  // Sem o título (quem o mostra já tem um, como a secção do Record_Page)
  bare?: boolean;
}

/** O «Histórico» de um registo: as alterações dele no registo de alterações da empresa. */
const Audit_History = ({ companyId, entityType, entityId, bare }: Audit_History_Props) => {
  const { t } = useTranslation();
  const { companies } = useCompanies();
  const company = companies.find((item) => item.id === companyId);
  const formatters = useAuditFormatters(company?.currency);
  const { items, loading, page, setPage, total, totalPages, pageSize } = useCompanyAudit(companyId, {
    entity: entityType,
    entityId,
  });

  return (
    <div className="Detail_Section Audit_History">
      {!bare && <span className="Detail_Section_Title">{t('audit.history')}</span>}
      {loading ? (
        <span className="Empty_Message">{t('common.loading')}</span>
      ) : items.length === 0 ? (
        <span className="Empty_Message">{t('audit.historyEmpty')}</span>
      ) : (
        <>
          <ul className="Audit_Events">
            {items.map((event) => (
              <Audit_Event_Row key={event.id} event={event} formatters={formatters} />
            ))}
          </ul>
          {totalPages > 1 && (
            <Global_Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              totalItems={total}
              pageSize={pageSize}
            />
          )}
        </>
      )}
    </div>
  );
};

export default Audit_History;

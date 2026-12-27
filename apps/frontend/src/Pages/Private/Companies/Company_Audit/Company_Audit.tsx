import { useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import { useCompanyAudit, type CompanyAuditFilters } from '../../../../Hooks/Companies/useCompanyAudit';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Export_Csv_Button from '../../../../Components/Buttons/Export_Csv_Button/Export_Csv_Button';
import { End_Points } from '../../../../Service/endPoints';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import Audit_Event_Row from './Audit_Event_Row';
import { useAuditFormatters } from './useAuditFormatters';
import { AUDIT_ENTITIES } from './auditText';
import './Company_Audit.scss';

const FILTER_KEYS = ['entity', 'userId', 'from', 'to'] as const;

/**
 * O registo de alterações da empresa (Definições → Registo de alterações, `audit.view`): quem
 * mudou o quê e quando, com os filtros no endereço e o CSV com os mesmos filtros.
 */
const Company_Audit = () => {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { companies } = useCompanies();
  const company = companies.find((item) => item.slug === slug);
  useBreadcrumbSegmentLabel(slug, company?.name);

  const [searchParams, setSearchParams] = useSearchParams();
  const filters: CompanyAuditFilters = Object.fromEntries(
    FILTER_KEYS.flatMap((key) => (searchParams.get(key) ? [[key, searchParams.get(key) as string]] : [])),
  );
  const set = (key: (typeof FILTER_KEYS)[number], value: string | number) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, String(value));
    else next.delete(key);
    setSearchParams(next, { replace: true });
  };

  const formatters = useAuditFormatters(company?.currency);
  const { items, users, loading, page, setPage, total, totalPages, pageSize } = useCompanyAudit(
    company?.id,
    filters,
  );
  const all = { value: '', label: t('audit.all') };
  const filtered = FILTER_KEYS.some((key) => filters[key]);

  if (!company) return null;

  return (
    <div className="Company_Audit">
      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('audit.title')}</span>
            <span className="Card_Subtitle">{loading ? ' ' : t('audit.count', { count: total })}</span>
          </div>
          <div className="Card_Header_Action">
            <Export_Csv_Button
              url={End_Points.Company_Audit_Export_Endpoint(company.id)}
              params={filters}
              fileName="registo-de-alteracoes"
              disabled={total === 0}
            />
          </div>
        </div>

        <div className="Audit_Filters">
          <div className="Audit_Filter">
            <label className="Eyebrow" htmlFor="audit-filter-entity">{t('audit.filterEntity')}</label>
            <Global_Dropdown
              id="audit-filter-entity"
              value={filters.entity ?? ''}
              onChange={(value) => set('entity', value)}
              options={[all, ...AUDIT_ENTITIES.map((entity) => ({ value: entity, label: t(`audit.entities.${entity}`) }))]}
            />
          </div>
          <div className="Audit_Filter">
            <label className="Eyebrow" htmlFor="audit-filter-user">{t('audit.filterUser')}</label>
            <Global_Dropdown
              id="audit-filter-user"
              value={filters.userId ?? ''}
              onChange={(value) => set('userId', value)}
              options={[all, ...users.map((user) => ({ value: user.id, label: user.name }))]}
            />
          </div>
          <div className="Audit_Filter Audit_Range">
            <label className="Eyebrow" htmlFor="audit-filter-from">{t('audit.filterDates')}</label>
            <div className="Audit_Range_Fields">
              <Global_Input
                id="audit-filter-from"
                type="date"
                value={filters.from ?? ''}
                onChange={(event) => set('from', event.target.value)}
              />
              <span className="Audit_Range_Sep">{t('audit.rangeTo')}</span>
              <Global_Input
                id="audit-filter-to"
                ariaLabel={t('audit.filterDateEnd')}
                type="date"
                value={filters.to ?? ''}
                onChange={(event) => set('to', event.target.value)}
              />
            </div>
          </div>
          {filtered && (
            <Simple_Button
              text={t('audit.clearFilters')}
              variant="Quiet"
              small
              auto
              onClick={() => setSearchParams({}, { replace: true })}
            />
          )}
        </div>

        {loading ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : items.length === 0 ? (
          <span className="Empty_Message">{t(filtered ? 'audit.emptyFiltered' : 'audit.empty')}</span>
        ) : (
          <>
            <ul className="Audit_Events Audit_Events_Page">
              {items.map((event) => (
                <Audit_Event_Row key={event.id} event={event} formatters={formatters} />
              ))}
            </ul>
            <Global_Pagination
              page={page}
              totalPages={totalPages}
              onPageChange={setPage}
              totalItems={total}
              pageSize={pageSize}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default Company_Audit;

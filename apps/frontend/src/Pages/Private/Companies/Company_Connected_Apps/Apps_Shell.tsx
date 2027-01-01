import type { ReactNode } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import './Connected_Apps.scss';

export type Apps_Company = NonNullable<ReturnType<typeof useCompany>['company']>;

/** O que as páginas das Apps ligadas têm em comum: a empresa a carregar ou não encontrada. */
const Apps_Shell = ({ children }: { children: (company: Apps_Company) => ReactNode }) => {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { company, loading } = useCompany();
  useBreadcrumbSegmentLabel(slug, company?.name);
  if (loading || !company)
    return (
      <div className="Connected_Apps">
        <span className="Connected_Apps_Message">{loading ? t('common.loading') : t('companies.notFound')}</span>
      </div>
    );
  return <div className="Connected_Apps">{children(company)}</div>;
};

export default Apps_Shell;

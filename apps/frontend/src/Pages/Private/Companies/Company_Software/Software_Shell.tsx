import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import '../../Finances/Earnings/Earnings.scss';
import './Company_Software.scss';

type Company = NonNullable<ReturnType<typeof useCompany>['company']>;

/**
 * O que as páginas do software têm em comum: a empresa a carregar ou não encontrada e o módulo
 * desligado (pelo endereço chega-se cá na mesma: diz-se onde se liga).
 */
const Software_Shell = ({ children }: { children: (company: Company) => ReactNode }) => {
  const { slug } = useParams();
  const { t } = useTranslation();
  const { company, activeModules, loading } = useCompany();

  useBreadcrumbSegmentLabel(slug, company?.name);

  if (loading || !company) {
    return (
      <div className="Earnings Company_Software">
        <span className="Software_Message">{loading ? t('common.loading') : t('companies.notFound')}</span>
      </div>
    );
  }

  if (!activeModules.some((item) => item.module.name === 'software')) {
    return (
      <div className="Earnings Company_Software">
        <div className="Empty_State">
          <span className="Empty_State_Title">{t('software.moduleOff')}</span>
          <Link className="Software_Link" to={`/Companies/${company.slug}/modulos`}>
            {t('software.moduleOffLink')}
          </Link>
        </div>
      </div>
    );
  }

  return <div className="Earnings Company_Software">{children(company)}</div>;
};

export default Software_Shell;

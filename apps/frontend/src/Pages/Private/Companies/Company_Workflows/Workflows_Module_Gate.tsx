import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import Page_Notice from '../../../../Components/Page_Notice/Page_Notice';

/** A área só com o módulo `workflows` ligado (senão o aviso com a ligação para os módulos). */
const Workflows_Module_Gate = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  const { company, activeModules, loading } = useCompany();

  if (loading || !company)
    return (
      <div className="Company_Workflows">
        <span className="Empty_Message">{loading ? t('common.loading') : t('companies.notFound')}</span>
      </div>
    );

  if (!activeModules.some((item) => item.module.name === 'workflows'))
    return (
      <Page_Notice
        title={t('workflows.moduleOff')}
        text={t('workflows.moduleOffText')}
        actionText={t('workflows.moduleOffLink')}
        actionPath={`/Companies/${company.slug}/modulos`}
      />
    );

  return <>{children}</>;
};

export default Workflows_Module_Gate;

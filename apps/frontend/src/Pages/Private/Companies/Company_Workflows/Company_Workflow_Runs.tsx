import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useWorkflows } from '../../../../Hooks/Workflows/useWorkflows';
import { End_Points } from '../../../../Service/endPoints';
import Runs_List from './Runs_List';
import Workflows_Module_Gate from './Workflows_Module_Gate';
import './Company_Workflows.scss';

const NO_FILTERS = {};

/** As execuções de todos os workflows em que as podes ver; cada uma abre na página do workflow. */
const Company_Workflow_Runs_Page = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { company } = useCompany();
  const { workflows } = useWorkflows(company?.id, NO_FILTERS);

  useBreadcrumbSegmentLabel(slug, company?.name);
  if (!company) return null;

  return (
    <div className="Company_Workflows">
      <div className="Page_Head">
        <div>
          <h1>{t('workflows.runs.title')}</h1>
          <div className="Page_Head_Sub">{t('workflows.runs.subtitle')}</div>
        </div>
      </div>
      <Runs_List
        url={End_Points.Company_Workflows_Endpoint(company.id, 'runs')}
        showWorkflow
        workflows={workflows.filter((workflow) => workflow.role !== 'viewer')}
        onOpen={(run) => navigate(`/Companies/${company.slug}/workflows/w/${run.workflow.id}?tab=runs&run=${run.id}`)}
      />
    </div>
  );
};

const Company_Workflow_Runs = () => (
  <Workflows_Module_Gate>
    <Company_Workflow_Runs_Page />
  </Workflows_Module_Gate>
);

export default Company_Workflow_Runs;

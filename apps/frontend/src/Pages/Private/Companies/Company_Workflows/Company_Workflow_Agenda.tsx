import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflowCatalog } from '../../../../Hooks/Workflows/useWorkflowCatalog';
import http from '../../../../Service/httpService';
import { End_Points } from '../../../../Service/endPoints';
import { useVisibleInterval } from '../../../../Hooks/useVisibleInterval';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import { localeOf } from '../../../../utils/locale';
import Node_Icon from './Node_Icon';
import Workflows_Module_Gate from './Workflows_Module_Gate';
import { dateTimeText } from './workflowFormat';
import './Company_Workflows.scss';

interface Agenda_Item {
  kind: 'workflow' | 'wait' | 'retry';
  id: string;
  workflowId: string;
  runId: string | null;
  name: string;
  software: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
  at: string;
  detail: string | null;
  nodeTypes: string[];
}

const REFRESH_MS = 60_000;

/**
 * A Agenda, como no MyHomeLab: o que vai correr e quando — os gatilhos de hora dos
 * workflows ligados e as execuções paradas num «Esperar» (ou à espera de voltar a tentar
 * um passo) —, por ordem. Cada linha abre o workflow (ou a execução).
 */
const Company_Workflow_Agenda_Page = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { company } = useCompany();
  const { nodeTypes } = useWorkflowCatalog(company?.id);
  const [items, setItems] = useState<Agenda_Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!company) return;
    try {
      const response = await http.get<Agenda_Item[]>(End_Points.Company_Workflows_Endpoint(company.id, 'agenda'));
      setItems(response.data);
      setError(null);
    } catch (reason) {
      setError(getErrorMessage(reason));
    }
  };

  useEffect(() => {
    void load();
    // ao abrir e ao mudar de empresa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [company?.id]);
  useVisibleInterval(() => void load(), REFRESH_MS);

  useBreadcrumbSegmentLabel(slug, company?.name);
  if (!company) return null;

  const open = (item: Agenda_Item) =>
    navigate(
      item.runId
        ? `/Companies/${company.slug}/workflows/w/${item.workflowId}?tab=runs&run=${item.runId}`
        : `/Companies/${company.slug}/workflows/w/${item.workflowId}`,
    );

  return (
    <div className="Company_Workflows">
      <div className="Page_Head">
        <div>
          <h1>{t('workflows.agenda.title')}</h1>
          <div className="Page_Head_Sub">{t('workflows.agenda.subtitle')}</div>
        </div>
      </div>

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('workflows.agenda.cardTitle')}</span>
            <span className="Card_Subtitle">
              {items === null ? ' ' : t('workflows.agenda.count', { count: items.length })}
            </span>
          </div>
        </div>
        {error && <div className="Workflow_Notice Danger">{error}</div>}
        {items === null ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : items.length === 0 ? (
          <div className="Card_Body">
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('workflows.agenda.emptyTitle')}</span>
              <span className="Empty_State_Text">{t('workflows.agenda.empty')}</span>
            </div>
          </div>
        ) : (
          <div className="Page_Table_Scroll">
            <table className="Page_Table">
              <thead>
                <tr>
                  <th>{t('workflows.agenda.when')}</th>
                  <th>{t('workflows.agenda.what')}</th>
                  <th>{t('workflows.agenda.kind')}</th>
                  <th>{t('workflows.agenda.steps')}</th>
                  <th>{t('workflows.list.linkedTo')}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={`${item.kind}:${item.id}`}
                    className="Clickable"
                    tabIndex={0}
                    onClick={() => open(item)}
                    onKeyDown={activateOnKey}
                  >
                    <td className="Num">{dateTimeText(item.at, locale)}</td>
                    <td>
                      <span className="Workflow_Agenda_Name">{item.name}</span>
                      {item.detail && <span className="Dim Workflow_Agenda_Detail">{item.detail}</span>}
                    </td>
                    <td>
                      <span className={`Pill${item.kind === 'workflow' ? '' : ' Info'}`}>
                        {t(`workflows.agenda.kinds.${item.kind}`)}
                      </span>
                    </td>
                    <td>
                      <span className="Workflow_Template_Icons">
                        {[...new Set(item.nodeTypes)].slice(0, 6).map((type) => (
                          <Node_Icon key={type} type={type} definition={nodeTypes.find((node) => node.type === type)} />
                        ))}
                      </span>
                    </td>
                    <td className="Dim">{item.software?.name ?? item.project?.name ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const Company_Workflow_Agenda = () => (
  <Workflows_Module_Gate>
    <Company_Workflow_Agenda_Page />
  </Workflows_Module_Gate>
);

export default Company_Workflow_Agenda;

import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useWorkflows, type Workflow_List_Filters } from '../../../../Hooks/Workflows/useWorkflows';
import { useWorkflowCatalog } from '../../../../Hooks/Workflows/useWorkflowCatalog';
import { RUN_STATUSES } from '../../../../Hooks/Workflows/workflowTypes';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import { activateOnKey } from '../../../../utils/rowKeyboard';
import { localeOf } from '../../../../utils/locale';
import Workflow_Form_Popover from './Workflow_Form_Popover';
import Workflow_Templates_Popover from './Workflow_Templates_Popover';
import Workflows_Module_Gate from './Workflows_Module_Gate';
import Run_Status_Pill from './Run_Status_Pill';
import { dateTimeText, typeKey } from './workflowFormat';
import { parseWorkflowImport } from './workflowTransfer';
import './Company_Workflows.scss';

/**
 * Os workflows da empresa (módulo `workflows`): os que vês (quem gere todos, os outros
 * os de que são membros), com o gatilho, se estão ligados, a última execução e o teu
 * papel; filtra-se pelo software, pelo projeto, ligado ou não e o estado da última.
 */
const Company_Workflows_Page = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { company, can } = useCompany();
  const [filters, setFilters] = useState<Workflow_List_Filters>({});
  const { workflows, loading, error, create, importWorkflow, templates, fromTemplate } = useWorkflows(company?.id, filters);
  const { setAlert } = useAlert();
  const importInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const { nodeTypes, options } = useWorkflowCatalog(company?.id);
  const [creating, setCreating] = useState(false);
  const [choosingTemplate, setChoosingTemplate] = useState(false);

  useBreadcrumbSegmentLabel(slug, company?.name);
  if (!company) return null;

  // Importar um ficheiro exportado (o desenho e as definições) como um workflow novo
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const parsed = parseWorkflowImport(await file.text());
    if (!parsed) {
      setAlert({ open: true, type: 'error', message: t('workflows.transfer.invalid') });
      return;
    }
    setImporting(true);
    try {
      const created = await importWorkflow(parsed);
      setAlert({ open: true, type: 'success', message: t('workflows.transfer.imported', { name: parsed.name }) });
      navigate(`/Companies/${company.slug}/workflows/w/${created.id}`);
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
    } finally {
      setImporting(false);
    }
  };

  const setFilter = (key: keyof Workflow_List_Filters, value: string) =>
    setFilters((current) => ({ ...current, [key]: value }));

  return (
    <div className="Company_Workflows">
      <div className="Page_Head">
        <div>
          <h1>{t('workflows.title')}</h1>
          <div className="Page_Head_Sub">{t('workflows.subtitle')}</div>
        </div>
        {can('workflows.create') && company.status !== 'inactive' && (
          <div className="Page_Head_Actions">
            <Simple_Button
              text={t('workflows.templates.title')}
              variant="Ghost"
              onClick={() => setChoosingTemplate(true)}
              auto
            />
            <Simple_Button
              text={t('workflows.transfer.import')}
              variant="Ghost"
              disabled={importing}
              onClick={() => importInput.current?.click()}
              auto
            />
            <Simple_Button text={t('workflows.list.new')} onClick={() => setCreating(true)} auto />
            <input
              ref={importInput}
              className="Workflow_File_Input"
              type="file"
              accept="application/json,.json"
              aria-label={t('workflows.transfer.import')}
              tabIndex={-1}
              onChange={(event) => {
                void importFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </div>
        )}
      </div>

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('workflows.list.cardTitle')}</span>
            <span className="Card_Subtitle">
              {loading ? '\u00a0' : t('workflows.list.count', { count: workflows.length })}
            </span>
          </div>
        </div>

        <div className="Card_Filters">
          {options.software.length > 0 && (
            <div className="Card_Filter">
              <label className="Eyebrow" htmlFor="workflows-filter-software">
                {t('workflows.filters.software')}
              </label>
              <Global_Dropdown
                id="workflows-filter-software"
                value={filters.softwareId ?? ''}
                onChange={(value) => setFilter('softwareId', String(value))}
                options={[
                  { value: '', label: t('workflows.filters.allSoftware') },
                  ...options.software.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            </div>
          )}
          {options.projects.length > 0 && (
            <div className="Card_Filter">
              <label className="Eyebrow" htmlFor="workflows-filter-project">
                {t('workflows.filters.project')}
              </label>
              <Global_Dropdown
                id="workflows-filter-project"
                value={filters.projectId ?? ''}
                onChange={(value) => setFilter('projectId', String(value))}
                options={[
                  { value: '', label: t('workflows.filters.allProjects') },
                  ...options.projects.map((item) => ({ value: item.id, label: item.name })),
                ]}
              />
            </div>
          )}
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="workflows-filter-state">
              {t('workflows.filters.state')}
            </label>
            <Global_Dropdown
              id="workflows-filter-state"
              value={filters.enabled ?? ''}
              onChange={(value) => setFilter('enabled', String(value))}
              options={[
                { value: '', label: t('workflows.filters.anyState') },
                { value: 'true', label: t('workflows.filters.enabled') },
                { value: 'false', label: t('workflows.filters.disabled') },
              ]}
            />
          </div>
          <div className="Card_Filter">
            <label className="Eyebrow" htmlFor="workflows-filter-last-run">
              {t('workflows.filters.lastRun')}
            </label>
            <Global_Dropdown
              id="workflows-filter-last-run"
              value={filters.status ?? ''}
              onChange={(value) => setFilter('status', String(value))}
              options={[
                { value: '', label: t('workflows.filters.anyLastRun') },
                ...RUN_STATUSES.map((item) => ({ value: item, label: t(`workflows.runStatus.${item}`) })),
                { value: 'none', label: t('workflows.filters.neverRan') },
              ]}
            />
          </div>
        </div>

        {loading ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : error ? (
          <span className="Empty_Message">{error}</span>
        ) : workflows.length === 0 ? (
          <div className="Card_Body">
            <div className="Empty_State">
              <span className="Empty_State_Title">{t('workflows.list.emptyTitle')}</span>
              <span className="Empty_State_Text">{t('workflows.list.emptyText')}</span>
            </div>
          </div>
        ) : (
          <div className="Page_Table_Scroll">
            <table className="Page_Table">
              <thead>
                <tr>
                  <th>{t('workflows.list.name')}</th>
                  <th>{t('workflows.list.trigger')}</th>
                  <th>{t('workflows.list.linkedTo')}</th>
                  <th>{t('workflows.list.state')}</th>
                  <th>{t('workflows.list.lastRun')}</th>
                  <th>{t('workflows.list.role')}</th>
                </tr>
              </thead>
              <tbody>
                {workflows.map((workflow) => (
                  <tr
                    key={workflow.id}
                    className="Clickable"
                    tabIndex={0}
                    onKeyDown={activateOnKey}
                    onClick={() => navigate(`/Companies/${company.slug}/workflows/w/${workflow.id}`)}
                  >
                    <td>
                      <div className="Workflow_List_Name">{workflow.name}</div>
                      {workflow.description && <div className="Dim Workflow_List_Sub">{workflow.description}</div>}
                    </td>
                    <td>{workflow.trigger ? t(`workflows.nodes.${typeKey(workflow.trigger)}.title`, { defaultValue: workflow.trigger }) : '—'}</td>
                    <td>
                      {[workflow.software?.name, workflow.project?.name].filter(Boolean).join(' · ') || (
                        <span className="Muted">—</span>
                      )}
                    </td>
                    <td>
                      <span className={`Pill${workflow.enabled ? ' Ok' : ''}`}>
                        {t(workflow.enabled ? 'workflows.list.enabled' : 'workflows.list.disabled')}
                      </span>
                    </td>
                    <td>
                      {workflow.lastRun ? (
                        <div className="Workflow_Last_Run">
                          <Run_Status_Pill status={workflow.lastRun.status} />
                          <span className="Dim Num Workflow_Date">
                            {dateTimeText(workflow.lastRun.startedAt, locale)}
                          </span>
                        </div>
                      ) : (
                        <span className="Muted">{t('workflows.list.neverRan')}</span>
                      )}
                    </td>
                    <td>
                      <span className="Pill">{t(`workflows.roles.${workflow.role}`)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {creating && (
        <Workflow_Form_Popover
          types={nodeTypes}
          options={options}
          onClose={() => setCreating(false)}
          onCreate={async (input) => {
            const created = await create(input);
            setCreating(false);
            navigate(`/Companies/${company.slug}/workflows/w/${created.id}`);
          }}
        />
      )}
      {choosingTemplate && (
        <Workflow_Templates_Popover
          types={nodeTypes}
          load={templates}
          onClose={() => setChoosingTemplate(false)}
          onCreate={async (key, input) => {
            const created = await fromTemplate(key, input);
            setChoosingTemplate(false);
            setAlert({ open: true, type: 'success', message: t('workflows.templates.created', { name: input.name }) });
            navigate(`/Companies/${company.slug}/workflows/w/${created.id}`);
          }}
        />
      )}
    </div>
  );
};

const Company_Workflows = () => (
  <Workflows_Module_Gate>
    <Company_Workflows_Page />
  </Workflows_Module_Gate>
);

export default Company_Workflows;

import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflow } from '../../../../Hooks/Workflows/useWorkflow';
import { useWorkflowCatalog } from '../../../../Hooks/Workflows/useWorkflowCatalog';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Page_Notice from '../../../../Components/Page_Notice/Page_Notice';
import Workflows_Module_Gate from './Workflows_Module_Gate';
import Workflow_Editor from './Workflow_Editor';
import Runs_List from './Runs_List';
import Run_View from './Run_View';
import Workflow_Versions from './Workflow_Versions';
import Workflow_Members from './Workflow_Members';
import Workflow_Settings from './Workflow_Settings';
import './Company_Workflows.scss';

const TABS = ['editor', 'runs', 'versions', 'members', 'settings'] as const;
type Tab = (typeof TABS)[number];

/**
 * Um workflow: o editor (o quadro, a paleta e o painel do nó), as execuções com o
 * detalhe de cada uma, as versões, os membros e as definições (`?tab=`). Em cima, ligar
 * e desligar (editor), «Correr agora» (runner com `workflows.run`) e apagar (owner).
 */
const Company_Workflow_Page = () => {
  const { slug, workflowId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { company } = useCompany();
  const data = useWorkflow(company?.id, workflowId);
  const { workflow, loading, error } = data;
  const { nodeTypes, options } = useWorkflowCatalog(company?.id);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useBreadcrumbSegmentLabel(slug, company?.name);
  useBreadcrumbSegmentLabel(workflowId, workflow?.name);

  const requested = params.get('tab') as Tab | null;
  const runId = params.get('run');

  const setParam = useCallback(
    (changes: Record<string, string | null>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const fail = (reason: unknown) => setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });

  if (!company) return null;
  if (loading && !workflow)
    return (
      <div className="Company_Workflows">
        <span className="Empty_Message">{t('common.loading')}</span>
      </div>
    );
  if (!workflow)
    return (
      <Page_Notice
        title={t('workflows.notFound')}
        text={error ?? t('workflows.notFoundText')}
        actionText={t('workflows.backToList')}
        actionPath={`/Companies/${company.slug}/workflows`}
      />
    );

  const tabs = TABS.filter((tab) => tab !== 'runs' || workflow.can.history);
  const tab: Tab = requested && tabs.includes(requested) ? requested : 'editor';
  const runsUrl = data.path('/runs');

  const act = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(false);
    }
  };

  const runNow = () =>
    act(async () => {
      const run = await data.runNow();
      setAlert({ open: true, type: 'success', message: t('workflows.page.runQueued') });
      if (workflow.can.history) setParam({ tab: 'runs', run: run.id });
    });

  return (
    <div className="Company_Workflows Workflow_Page">
      <div className="Page_Head">
        <div>
          <h1>{workflow.name}</h1>
          <div className="Page_Head_Sub">
            {[workflow.description, workflow.software?.name, workflow.project?.name].filter(Boolean).join(' · ') ||
              t('workflows.page.noDescription')}
          </div>
        </div>
        <div className="Page_Head_Actions">
          <span className="Pill">{t(`workflows.roles.${workflow.role}`)}</span>
          <div className="Workflow_Enabled">
            <button
              type="button"
              role="switch"
              aria-checked={workflow.enabled}
              aria-label={t('workflows.page.enabled')}
              className={`Switch${workflow.enabled ? ' On' : ''}`}
              disabled={!workflow.can.edit || busy}
              onClick={() => void act(() => data.setEnabled(!workflow.enabled))}
            />
            <span>{t(workflow.enabled ? 'workflows.list.enabled' : 'workflows.list.disabled')}</span>
          </div>
          {workflow.can.run && (
            <Simple_Button text={t('workflows.page.runNow')} auto disabled={busy} onClick={() => void runNow()} />
          )}
          {workflow.can.manage && (
            <Simple_Button text={t('workflows.page.delete')} variant="Ghost" auto onClick={() => setDeleting(true)} />
          )}
        </div>
      </div>

      {company.status === 'inactive' && <div className="Workflow_Notice">{t('workflows.page.companyInactive')}</div>}
      {workflow.triggerWarning?.kind === 'queue_full' && (
        <div className="Workflow_Notice">
          {t('workflows.page.queueFull', { limit: workflow.triggerWarning.limit ?? '' })}
        </div>
      )}
      {workflow.problems.length > 0 && (
        <div className="Workflow_Notice">{t('workflows.page.problems', { count: workflow.problems.length })}</div>
      )}

      <div className="Page_Tabs" role="tablist">
        {tabs.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={tab === item}
            className={tab === item ? 'Active' : ''}
            onClick={() => setParam({ tab: item === 'editor' ? null : item, run: null })}
          >
            {t(`workflows.tabs.${item}`)}
            {item === 'members' && <span className="Page_Tabs_Count">{workflow.members.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'editor' && (
        <Workflow_Editor
          key={workflow.id}
          workflow={workflow}
          types={nodeTypes}
          options={options}
          onSave={async (nodes, edges) => {
            try {
              await data.save({ nodes, edges });
              setAlert({ open: true, type: 'success', message: t('workflows.editor.saved') });
            } catch (reason) {
              fail(reason);
              throw reason;
            }
          }}
        />
      )}

      {tab === 'runs' && (
        <div className="Workflow_Runs_Tab">
          {runId && (
            <Run_View
              key={runId}
              url={data.path(`/runs/${runId}`)}
              types={nodeTypes}
              onClose={() => setParam({ run: null })}
              onRetried={(id) => setParam({ run: id })}
            />
          )}
          <Runs_List url={runsUrl} selectedId={runId} onOpen={(run) => setParam({ run: run.id })} />
        </div>
      )}

      {tab === 'versions' && (
        <Workflow_Versions
          url={data.path('/versions')}
          types={nodeTypes}
          canRestore={workflow.can.edit}
          onRestore={(versionId) => data.restore(versionId)}
        />
      )}

      {tab === 'members' && (
        <Workflow_Members
          workflow={workflow}
          options={options}
          onAdd={data.addMember}
          onUpdate={data.updateMember}
          onRemove={data.removeMember}
        />
      )}

      {tab === 'settings' && (
        <Workflow_Settings key={workflow.updatedAt} workflow={workflow} options={options} onSave={data.save} />
      )}

      {deleting && (
        <Confirm_Popover
          title={t('workflows.page.deleteTitle')}
          message={t('workflows.page.deleteConfirm', { name: workflow.name })}
          confirmText={t('workflows.page.delete')}
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            try {
              await data.remove();
              navigate(`/Companies/${company.slug}/workflows`);
            } catch (reason) {
              fail(reason);
            }
          }}
        />
      )}
    </div>
  );
};

const Company_Workflow = () => (
  <Workflows_Module_Gate>
    <Company_Workflow_Page />
  </Workflows_Module_Gate>
);

export default Company_Workflow;

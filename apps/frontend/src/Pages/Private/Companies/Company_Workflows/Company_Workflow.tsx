import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useWorkflow } from '../../../../Hooks/Workflows/useWorkflow';
import { useWorkflows } from '../../../../Hooks/Workflows/useWorkflows';
import { useWorkflowCatalog } from '../../../../Hooks/Workflows/useWorkflowCatalog';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Page_Notice from '../../../../Components/Page_Notice/Page_Notice';
import * as Icon from '../../../../Imports/icons';
import { localeOf } from '../../../../utils/locale';
import Workflows_Module_Gate from './Workflows_Module_Gate';
import Workflow_Editor from './Workflow_Editor';
import Runs_List from './Runs_List';
import Run_View from './Run_View';
import Run_With_Data from './Run_With_Data';
import Workflow_Members from './Workflow_Members';
import Workflow_Settings from './Workflow_Settings';
import { useWorkflowDraft } from './useWorkflowDraft';
import { dateTimeText } from './workflowFormat';
import './Company_Workflows.scss';

const NO_FILTERS = {};

/**
 * Um workflow, como no MyHomeLab: em cima o nome, se está ligado, a próxima volta e
 * as ações — Editar / Execuções, Definições (o painel com as definições, os membros,
 * duplicar e apagar), Ligar/Desligar, Correr agora, Correr com dados e Guardar (o
 * rascunho do editor; Ctrl+S). Por baixo, o editor ou as execuções (`?tab=runs`, com
 * a lista à esquerda e a escolhida à direita, `&run=`).
 */
const Company_Workflow_Page = () => {
  const { slug, workflowId } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const { setAlert } = useAlert();
  const { company, can } = useCompany();
  const data = useWorkflow(company?.id, workflowId);
  const { workflow, loading, error } = data;
  const { workflows, importWorkflow } = useWorkflows(company?.id, NO_FILTERS);
  const { nodeTypes, options: catalogOptions } = useWorkflowCatalog(company?.id);
  // Os outros workflows (o «Correr outro workflow», a falha de um): os das opções ou, sem eles, os da lista
  const options = useMemo(
    () => ({
      ...catalogOptions,
      workflows: catalogOptions.workflows ?? workflows.map((item) => ({ id: item.id, name: item.name })),
    }),
    [catalogOptions, workflows],
  );
  const draft = useWorkflowDraft(workflow);
  const [busy, setBusy] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [panel, setPanel] = useState<'settings' | 'members' | null>(() =>
    params.get('tab') === 'settings' ? 'settings' : params.get('tab') === 'members' ? 'members' : null,
  );
  const [dataPanel, setDataPanel] = useState<'run' | 'simulate' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  useBreadcrumbSegmentLabel(slug, company?.name);
  useBreadcrumbSegmentLabel(workflowId, workflow?.name);

  const mode = params.get('tab') === 'runs' ? 'runs' : 'edit';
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

  // Sair com mudanças por guardar: o browser pergunta
  useEffect(() => {
    if (!draft.dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft.dirty]);

  const save = async () => {
    if (!workflow || !draft.dirty) return true;
    const count = draft.mark();
    setBusy(true);
    try {
      const saved = await data.save({ nodes: draft.nodes, edges: draft.edges });
      draft.markSaved(count, saved);
      setAlert({ open: true, type: 'success', message: t('workflows.editor.saved') });
      return true;
    } catch (reason) {
      fail(reason);
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Ctrl+S guarda (também com o foco num campo)
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (workflow?.can.edit && draft.dirty && !busy) void save();
      }
    };
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  });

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

  const canSimulate = workflow.can.edit || workflow.can.run;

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

  // Com mudanças por guardar, guarda-se antes de ligar ou de correr (corre o que se vê)
  const saveFirst = async () => !draft.dirty || !workflow.can.edit || (await save());

  const toggleEnabled = async () => {
    if (!(await saveFirst())) return;
    await act(() => data.setEnabled(!workflow.enabled));
  };

  const runNow = async (runData?: Record<string, unknown>) => {
    if (!(await saveFirst())) return;
    await act(async () => {
      const run = await data.runNow(runData);
      setDataPanel(null);
      setAlert({ open: true, type: 'success', message: t('workflows.page.runQueued') });
      if (workflow.can.history) setParam({ tab: 'runs', run: run.id });
    });
  };

  const simulate = async (simulationData?: Record<string, unknown>, nodeId?: string) => {
    setDataPanel(null);
    setSimulating(true);
    try {
      draft.setSimulation(await data.simulate({ nodes: draft.nodes, edges: draft.edges }, simulationData, nodeId));
    } catch (reason) {
      fail(reason);
    } finally {
      setSimulating(false);
    }
  };

  const duplicate = async () => {
    await act(async () => {
      const created = await importWorkflow({
        name: t('workflows.editor.copyName', { name: workflow.name }).slice(0, 120),
        graph: { nodes: draft.nodes, edges: draft.edges },
        settings: workflow.settings,
      });
      setPanel(null);
      setAlert({ open: true, type: 'success', message: t('workflows.page.duplicated') });
      navigate(`/Companies/${company.slug}/workflows/w/${created.id}`);
    });
  };

  const nameLine = [workflow.software?.name, workflow.project?.name].filter(Boolean).join(' · ');

  return (
    <div className="Company_Workflows Workflow_Page">
      <header className="Workflow_Header">
        <div className="Workflow_Title">
          <h1 title={workflow.description || undefined}>{workflow.name}</h1>
          <div className="Workflow_Title_Meta">
            <span className={`Pill${workflow.enabled ? ' Ok' : ''}`}>
              {t(workflow.enabled ? 'workflows.list.enabled' : 'workflows.list.disabled')}
            </span>
            {nameLine && <span>{nameLine}</span>}
            {workflow.nextRunAt && workflow.enabled && (
              <span className="Num">
                {t('workflows.page.nextRun', { date: dateTimeText(workflow.nextRunAt, locale) })}
              </span>
            )}
            <span className="Pill">{t(`workflows.roles.${workflow.role}`)}</span>
            {draft.dirty && (
              <>
                <span className="Pill Warn">{t('workflows.editor.unsaved')}</span>
                <button type="button" className="Workflow_Link" onClick={() => setDiscarding(true)}>
                  {t('workflows.editor.discard')}
                </button>
              </>
            )}
          </div>
        </div>
        <div className="Workflow_Header_Actions">
          {workflow.can.history && (
            <div className="Tabs" role="tablist" aria-label={t('workflows.page.modes')}>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'edit'}
                className={mode === 'edit' ? 'Active' : ''}
                onClick={() => setParam({ tab: null, run: null })}
              >
                {t('workflows.page.edit')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'runs'}
                className={mode === 'runs' ? 'Active' : ''}
                onClick={() => setParam({ tab: 'runs' })}
              >
                {t('workflows.tabs.runs')}
              </button>
            </div>
          )}
          <button
            type="button"
            className={`Workflow_Header_Button${panel ? ' Active' : ''}`}
            aria-pressed={Boolean(panel)}
            onClick={() => setPanel(panel ? null : 'settings')}
          >
            <Icon.Settings />
            {t('workflows.tabs.settings')}
          </button>
          {workflow.can.edit && (
            <Simple_Button
              text={t(workflow.enabled ? 'workflows.page.disable' : 'workflows.page.enable')}
              variant="Ghost"
              auto
              disabled={busy}
              onClick={() => void toggleEnabled()}
            />
          )}
          {workflow.can.run && (
            <>
              <Simple_Button
                text={t('workflows.page.runNow')}
                variant="Ghost"
                auto
                disabled={busy}
                onClick={() => void runNow()}
              />
              <Simple_Button
                text={t('workflows.page.runWithData')}
                variant="Ghost"
                auto
                disabled={busy}
                onClick={() => setDataPanel('run')}
              />
            </>
          )}
          {workflow.can.edit && (
            <Simple_Button
              text={t('workflows.editor.save')}
              auto
              disabled={!draft.dirty || busy}
              onClick={() => void save()}
            />
          )}
        </div>
      </header>

      {company.status === 'inactive' && <div className="Workflow_Notice">{t('workflows.page.companyInactive')}</div>}
      {workflow.triggerWarning?.kind === 'queue_full' && (
        <div className="Workflow_Notice">
          {t('workflows.page.queueFull', { limit: workflow.triggerWarning.limit ?? '' })}
        </div>
      )}
      {workflow.problems.length > 0 && !draft.dirty && (
        <div className="Workflow_Notice">{t('workflows.page.problems', { count: workflow.problems.length })}</div>
      )}

      <div className="Workflow_Body">
        {mode === 'edit' ? (
          <Workflow_Editor
            key={workflow.id}
            workflow={workflow}
            types={nodeTypes}
            options={options}
            draft={draft}
            versionsUrl={data.path('/versions')}
            canSimulate={canSimulate}
            simulating={simulating}
            onSimulate={(nodeId) => void simulate(undefined, nodeId)}
            onSimulateWithData={() => setDataPanel('simulate')}
            onTestNode={(nodeId, inputs, dryRun) =>
              data.testNode({ nodes: draft.nodes, edges: draft.edges }, nodeId, inputs, dryRun)
            }
            loadSamples={data.samples}
            onRestoreVersion={async (versionId) => {
              const restored = await data.restore(versionId);
              draft.reset(restored);
              setAlert({ open: true, type: 'success', message: t('workflows.versions.restored') });
            }}
          />
        ) : (
          <div className="Workflow_Runs_Tab">
            <aside className="Workflow_Runs_Side">
              <Runs_List
                url={data.path('/runs')}
                compact
                selectedId={runId}
                onOpen={(run) => setParam({ run: run.id })}
                onFirst={(run) => !runId && setParam({ run: run.id })}
              />
            </aside>
            <div className="Workflow_Runs_Main">
              {runId ? (
                <Run_View
                  key={runId}
                  url={data.path(`/runs/${runId}`)}
                  types={nodeTypes}
                  onClose={() => setParam({ run: null })}
                  onRetried={(id) => setParam({ run: id })}
                  onUseData={
                    canSimulate
                      ? (runData) => {
                          setParam({ tab: null, run: null });
                          void simulate(runData);
                        }
                      : undefined
                  }
                />
              ) : (
                <div className="Page_Card Workflow_Run_Loading">
                  <span className="Empty_Message">{t('workflows.runs.pick')}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {panel && (
          <aside
            className="Workflow_Drawer Wide Workflow_Settings_Drawer"
            role="dialog"
            aria-label={t('workflows.tabs.settings')}
          >
            <header className="Workflow_Drawer_Head">
              <div className="Tabs" role="tablist">
                {(['settings', 'members'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={panel === item}
                    className={panel === item ? 'Active' : ''}
                    onClick={() => setPanel(item)}
                  >
                    {t(`workflows.tabs.${item}`)}
                    {item === 'members' && <span className="Page_Tabs_Count"> {workflow.members.length}</span>}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="Icon_Button Tiny"
                onClick={() => setPanel(null)}
                aria-label={t('common.close')}
              >
                <Icon.Close />
              </button>
            </header>
            <div className="Workflow_Drawer_Body">
              {panel === 'settings' ? (
                <Workflow_Settings key={workflow.updatedAt} workflow={workflow} options={options} onSave={data.save} />
              ) : (
                <Workflow_Members
                  workflow={workflow}
                  options={options}
                  onAdd={data.addMember}
                  onUpdate={data.updateMember}
                  onRemove={data.removeMember}
                />
              )}
            </div>
            {(workflow.can.manage || can('workflows.create')) && (
              <footer className="Workflow_Drawer_Foot">
                {can('workflows.create') && company.status !== 'inactive' && (
                  <Simple_Button
                    text={t('workflows.page.duplicate')}
                    variant="Ghost"
                    small
                    auto
                    disabled={busy}
                    onClick={() => void duplicate()}
                  />
                )}
                {workflow.can.manage && (
                  <Simple_Button
                    text={t('workflows.page.delete')}
                    variant="Danger"
                    small
                    auto
                    onClick={() => setDeleting(true)}
                  />
                )}
              </footer>
            )}
          </aside>
        )}
      </div>

      {dataPanel && (
        <Run_With_Data
          mode={dataPanel}
          busy={busy || simulating}
          onSubmit={(values) => (dataPanel === 'run' ? runNow(values) : simulate(values))}
          onClose={() => setDataPanel(null)}
        />
      )}

      {discarding && (
        <Confirm_Popover
          title={t('workflows.editor.discardTitle')}
          message={t('workflows.editor.discardConfirm')}
          confirmText={t('workflows.editor.discard')}
          onClose={() => setDiscarding(false)}
          onConfirm={() => {
            draft.reset();
            setDiscarding(false);
          }}
        />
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
              draft.reset();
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

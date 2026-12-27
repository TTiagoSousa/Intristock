import { useCallback, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import { useProject } from '../../../../Hooks/Projects/useProject';
import { roleCan, type Project_Task, type Task_Filters } from '../../../../Hooks/Projects/projectTypes';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Page_Notice from '../../../../Components/Page_Notice/Page_Notice';
import * as Icon from '../../../../Imports/icons';
import Project_Filters from './Project_Filters';
import { FILTER_PARAMS } from './projectFormat';
import Project_Board from './Project_Board';
import Project_List from './Project_List';
import Project_Cycles from './Project_Cycles';
import Project_Modules from './Project_Modules';
import Project_Settings from './Project_Settings';
import Task_Create_Popover from './Task_Create_Popover';
import Task_Panel from './Task_Panel';
import './Company_Projects.scss';

const VIEWS = ['board', 'list', 'cycles', 'modules'] as const;
type View = (typeof VIEWS)[number];

/**
 * Um projeto, como o quadro do MyHomeLab: as vistas (Quadro, Lista, Ciclos, Módulos), os
 * filtros no URL, o painel da tarefa (`?task=`) e, aos admins, as definições.
 */
const Company_Project = () => {
  const { slug, projectId } = useParams();
  const [params, setParams] = useSearchParams();
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { company, loading: loadingCompany } = useCompany();

  const view: View = VIEWS.includes(params.get('view') as View) ? (params.get('view') as View) : 'board';
  const filters: Task_Filters = Object.fromEntries(
    Object.entries(FILTER_PARAMS).map(([key, param]) => [key, params.get(param) ?? undefined]),
  );
  const openTaskId = params.get('task');

  const data = useProject(company?.id, projectId, filters);
  const { project, tasks, loading, error, reloadProject, reloadTasks } = data;
  const [settingsOpen, setSettingsOpen] = useState(false);
  // undefined = fechado; string = a coluna onde entra
  const [newTaskState, setNewTaskState] = useState<string | null | undefined>(undefined);

  useBreadcrumbSegmentLabel(slug, company?.name);
  useBreadcrumbSegmentLabel(projectId, project?.name);

  const setParam = useCallback(
    (changes: Record<string, string | null>) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          for (const [key, value] of Object.entries(changes)) {
            if (value === null || value === '') next.delete(key);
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

  if (loadingCompany || !company || (loading && !project)) {
    return (
      <div className="Company_Projects">
        <span className="Empty_Message">
          {loadingCompany || loading ? t('common.loading') : t('companies.notFound')}
        </span>
      </div>
    );
  }

  if (!project) {
    return (
      <Page_Notice
        title={t('projects.notFound')}
        text={error ?? t('projects.notFoundText')}
        actionText={t('projects.backToList')}
        actionPath={`/Companies/${company.slug}/projetos`}
      />
    );
  }

  const canEdit = roleCan(project.role, 'edit') && !project.archivedAt;
  const isAdmin = roleCan(project.role, 'admin');
  const openTask = (task: Pick<Project_Task, 'id'>) => setParam({ task: task.id });

  const quickAdd = async (stateId: string, title: string) => {
    try {
      await data.createTask({ title, stateId });
    } catch (reason) {
      fail(reason);
    }
  };

  const move = (
    task: Project_Task,
    stateId: string,
    placement: { position: number; beforeId: string | null; afterId: string | null },
  ) => data.moveTask(task, stateId, placement).catch(fail);

  const togglePin = () => data.setPinned(!project.pinned).catch(fail);

  return (
    <div className="Company_Projects Project_Page">
      <div className="Page_Head">
        <div>
          <h1 className="Project_Title">
            <span className={`Project_Swatch Color_${project.color}`} />
            <span className="Project_Key">{project.identifier}</span>
            {project.name}
          </h1>
          {project.description && <div className="Page_Head_Sub">{project.description}</div>}
        </div>
        <div className="Page_Head_Actions">
          <button
            type="button"
            className={`Icon_Button Project_Pin${project.pinned ? ' Pinned' : ''}`}
            aria-pressed={project.pinned}
            aria-label={t(project.pinned ? 'projects.unpin' : 'projects.pin')}
            title={t(project.pinned ? 'projects.unpin' : 'projects.pin')}
            onClick={togglePin}
          >
            <Icon.Favorite />
          </button>
          {isAdmin && (
            <button
              type="button"
              className="Icon_Button"
              aria-label={t('projects.settings.title')}
              title={t('projects.settings.title')}
              onClick={() => setSettingsOpen(true)}
            >
              <Icon.Settings />
            </button>
          )}
          {canEdit && <Simple_Button text={t('projects.task.new')} onClick={() => setNewTaskState(null)} auto />}
        </div>
      </div>

      {project.archivedAt && <div className="Project_Notice">{t('projects.archivedNotice')}</div>}
      {!project.archivedAt && !canEdit && <div className="Project_Notice">{t('projects.readOnly')}</div>}

      <div className="Project_Toolbar">
        <div className="Page_Tabs" role="tablist">
          {VIEWS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={view === item}
              className={view === item ? 'Active' : ''}
              onClick={() => setParam({ view: item === 'board' ? null : item })}
            >
              {t(`projects.views.${item}`)}
            </button>
          ))}
        </div>
        {(view === 'board' || view === 'list') && (
          <Project_Filters project={project} tasks={tasks} params={params} setParam={setParam} />
        )}
      </div>

      {view === 'board' && (
        <Project_Board
          project={project}
          tasks={tasks}
          canEdit={canEdit}
          onOpen={openTask}
          onMove={move}
          onQuickAdd={quickAdd}
        />
      )}
      {view === 'list' && (
        <Project_List project={project} tasks={tasks} canEdit={canEdit} onOpen={openTask} onQuickAdd={quickAdd} />
      )}
      {view === 'cycles' && (
        <Project_Cycles
          project={project}
          tasks={tasks}
          onShow={(cycleId) => setParam({ view: null, cycle: cycleId })}
        />
      )}
      {view === 'modules' && (
        <Project_Modules
          project={project}
          tasks={tasks}
          onShow={(moduleId) => setParam({ view: null, module: moduleId })}
        />
      )}

      {openTaskId && (
        <Task_Panel
          key={openTaskId}
          project={project}
          base={data.path()}
          taskId={openTaskId}
          onOpenTask={(id) => setParam({ task: id })}
          onClose={() => setParam({ task: null })}
          onChanged={reloadTasks}
        />
      )}

      {newTaskState !== undefined && (
        <Task_Create_Popover
          project={project}
          stateId={newTaskState}
          onClose={() => setNewTaskState(undefined)}
          onCreate={async (input) => {
            const task = await data.createTask(input);
            setNewTaskState(undefined);
            openTask(task);
          }}
        />
      )}

      {settingsOpen && (
        <Project_Settings
          project={project}
          base={data.path()}
          companySlug={company.slug}
          onClose={() => setSettingsOpen(false)}
          onChanged={async () => {
            await reloadProject();
            await reloadTasks();
          }}
        />
      )}
    </div>
  );
};

export default Company_Project;

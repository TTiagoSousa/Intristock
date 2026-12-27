import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import * as Icon from '../../../../Imports/icons';
import { TASK_PRIORITIES, type Project_Detail, type Project_Task } from '../../../../Hooks/Projects/projectTypes';
import { FILTER_PARAMS } from './projectFormat';

interface Project_Filters_Props {
  project: Project_Detail;
  tasks: Project_Task[];
  params: URLSearchParams;
  setParam: (changes: Record<string, string | null>) => void;
}

/** A pesquisa (com 300 ms de espera) e os filtros do quadro e da lista, todos no URL. */
const Project_Filters = ({ project, tasks, params, setParam }: Project_Filters_Props) => {
  const { t } = useTranslation();
  const urlSearch = params.get('q') ?? '';
  const [search, setSearch] = useState(urlSearch);
  // O Voltar/Avançar muda o URL: a caixa acompanha
  const [seenSearch, setSeenSearch] = useState(urlSearch);
  if (seenSearch !== urlSearch) {
    setSeenSearch(urlSearch);
    setSearch(urlSearch);
  }

  useEffect(() => {
    if (search === urlSearch) return;
    const timer = window.setTimeout(() => setParam({ q: search.trim() || null }), 300);
    return () => window.clearTimeout(timer);
  }, [search, urlSearch, setParam]);

  const all = { value: '', label: t('projects.filters.all') };
  const labels = [
    ...new Set([...project.settings.labels.map((label) => label.name), ...tasks.flatMap((task) => task.labels)]),
  ];
  const active = Object.values(FILTER_PARAMS).filter((param) => params.get(param)).length;

  const dropdown = (param: string, label: string, options: { value: string; label: string }[]) => (
    <div className="Project_Filter">
      <span className="Eyebrow">{label}</span>
      <Global_Dropdown
        value={params.get(param) ?? ''}
        onChange={(value) => setParam({ [param]: String(value) || null })}
        options={[all, ...options]}
      />
    </div>
  );

  return (
    <div className="Card Project_Filters">
      <div className="Project_Filter Search">
        <span className="Eyebrow">{t('projects.filters.search')}</span>
        <Global_Input
          value={search}
          icon={Icon.Search}
          placeholder={t('projects.filters.searchPlaceholder')}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      {dropdown(
        'state',
        t('projects.filters.state'),
        project.states.map((state) => ({ value: state.id, label: state.name })),
      )}
      {dropdown('assignee', t('projects.filters.assignee'), [
        { value: 'none', label: t('projects.task.nobody') },
        ...project.people.map((user) => ({ value: user.id, label: user.fullName })),
      ])}
      {dropdown(
        'priority',
        t('projects.filters.priority'),
        TASK_PRIORITIES.map((priority) => ({ value: priority, label: t(`projects.priorities.${priority}`) })),
      )}
      {labels.length > 0 &&
        dropdown(
          'label',
          t('projects.filters.label'),
          labels.map((label) => ({ value: label, label })),
        )}
      {project.modules.length > 0 &&
        dropdown(
          'module',
          t('projects.filters.module'),
          project.modules.map((module) => ({ value: module.id, label: module.name })),
        )}
      {project.cycles.length > 0 &&
        dropdown('cycle', t('projects.filters.cycle'), [
          { value: 'none', label: t('projects.task.noCycle') },
          ...project.cycles.map((cycle) => ({ value: cycle.id, label: cycle.name })),
        ])}
      {active > 0 && (
        <button
          type="button"
          className="Project_Filters_Clear"
          onClick={() => {
            setSearch('');
            setParam(Object.fromEntries(Object.values(FILTER_PARAMS).map((param) => [param, null])));
          }}
        >
          {t('projects.filters.clear', { count: active })}
        </button>
      )}
    </div>
  );
};

export default Project_Filters;

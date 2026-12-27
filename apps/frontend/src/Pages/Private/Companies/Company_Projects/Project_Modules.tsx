import { useTranslation } from 'react-i18next';
import { CLOSED_GROUPS, type Project_Detail, type Project_Task } from '../../../../Hooks/Projects/projectTypes';

interface Project_Modules_Props {
  project: Project_Detail;
  tasks: Project_Task[];
  onShow: (moduleId: string) => void;
}

/** Os módulos: a descrição, as tarefas abertas e feitas de cada um e o link para o quadro. */
const Project_Modules = ({ project, tasks, onShow }: Project_Modules_Props) => {
  const { t } = useTranslation();

  if (!project.modules.length) {
    return (
      <div className="Card Empty_State">
        <span className="Empty_State_Title">{t('projects.modules.emptyTitle')}</span>
        <span className="Empty_State_Text">{t('projects.modules.emptyText')}</span>
      </div>
    );
  }

  return (
    <div className="Project_Groups">
      {project.modules.map((module) => {
        const items = tasks.filter((task) => task.modules.some((item) => item.id === module.id));
        const done = items.filter((task) => CLOSED_GROUPS.includes(task.state.group)).length;
        const pct = items.length ? Math.round((done / items.length) * 100) : 0;
        return (
          <div key={module.id} className="Card Padded Project_Group_Card">
            <div className="Project_Group_Head">
              <span className="Project_Group_Name">{module.name}</span>
              <span className="Pill">{t('projects.modules.open', { count: items.length - done })}</span>
            </div>
            {module.description && <span className="Project_Group_Sub">{module.description}</span>}
            <div
              className="Project_Progress"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${pct}%` }} />
            </div>
            <div className="Project_Group_Foot">
              <span className="Muted">{t('projects.cycles.progress', { done, total: items.length })}</span>
              <button type="button" className="Projects_Link" onClick={() => onShow(module.id)}>
                {t('projects.cycles.show')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default Project_Modules;

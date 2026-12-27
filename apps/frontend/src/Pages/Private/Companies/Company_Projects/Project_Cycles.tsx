import { useTranslation } from 'react-i18next';
import { CLOSED_GROUPS, type Project_Detail, type Project_Task } from '../../../../Hooks/Projects/projectTypes';
import { formatDateOnly, localToday } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';

interface Project_Cycles_Props {
  project: Project_Detail;
  tasks: Project_Task[];
  onShow: (cycleId: string) => void;
}

/** Os ciclos: as datas, se está a decorrer, as tarefas feitas de todas e o link para o quadro. */
const Project_Cycles = ({ project, tasks, onShow }: Project_Cycles_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const today = localToday();
  const day = (value: string) => formatDateOnly(value, locale, { day: '2-digit', month: 'short', year: 'numeric' });

  if (!project.cycles.length) {
    return (
      <div className="Card Empty_State">
        <span className="Empty_State_Title">{t('projects.cycles.emptyTitle')}</span>
        <span className="Empty_State_Text">{t('projects.cycles.emptyText')}</span>
      </div>
    );
  }

  return (
    <div className="Project_Groups">
      {project.cycles.map((cycle) => {
        const items = tasks.filter((task) => task.cycleId === cycle.id);
        const done = items.filter((task) => CLOSED_GROUPS.includes(task.state.group)).length;
        const status = cycle.endDate < today ? 'done' : cycle.startDate > today ? 'upcoming' : 'current';
        const pct = items.length ? Math.round((done / items.length) * 100) : 0;
        return (
          <div key={cycle.id} className="Card Padded Project_Group_Card">
            <div className="Project_Group_Head">
              <span className="Project_Group_Name">{cycle.name}</span>
              <span className={`Pill${status === 'current' ? ' Info' : status === 'done' ? ' Ok' : ''}`}>
                {t(`projects.cycles.${status}`)}
              </span>
            </div>
            <span className="Project_Group_Sub">
              {day(cycle.startDate)} – {day(cycle.endDate)}
            </span>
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
              <button type="button" className="Projects_Link" onClick={() => onShow(cycle.id)}>
                {t('projects.cycles.show')}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default Project_Cycles;

import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { usePinnedProjects } from '../../../Hooks/Projects/usePinnedProjects';

/**
 * Os projetos que a pessoa fixou (a estrela na página do projeto), de todas as empresas,
 * num cartão como os das visões gerais: o cabeçalho com a contagem e um atalho por projeto.
 * Só os que ela ainda pode abrir; sem nenhum, o estado vazio diz como se fixa.
 */
const Pinned_Projects = () => {
  const { t } = useTranslation();
  const { projects, loading } = usePinnedProjects();

  return (
    <section className="Page_Card Pinned_Projects">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('dashboard.pinnedProjects.title')}</span>
          <span className="Card_Subtitle">
            {loading ? '\u00a0' : t('dashboard.pinnedProjects.count', { count: projects.length })}
          </span>
        </div>
      </div>

      <div className="Card_Body">
        {loading ? (
          <div className="Pinned_Projects_Placeholder" aria-hidden="true" />
        ) : projects.length === 0 ? (
          <div className="Empty_State">
            <span className="Empty_State_Title">{t('dashboard.pinnedProjects.emptyTitle')}</span>
            <span className="Empty_State_Text">{t('dashboard.pinnedProjects.empty')}</span>
          </div>
        ) : (
          <div className="Grid Auto_280">
            {projects.map((project) => (
              <Link
                key={project.id}
                className="Pinned_Project"
                to={`/Companies/${project.company.slug}/projetos/${project.id}`}
                aria-label={`${project.name} · ${project.company.name} · ${t('dashboard.pinnedProjects.openTasks', { count: project.openTasks })}`}
              >
                <span className={`Pinned_Project_Badge Color_${project.color}`}>{project.identifier}</span>
                <span className="Pinned_Project_Text">
                  <span className="Pinned_Project_Name">{project.name}</span>
                  <span className="Pinned_Project_Sub">{project.company.name}</span>
                </span>
                <span className="Pinned_Project_Count">
                  <span className="Num">{project.openTasks}</span>
                  <span>{t('dashboard.pinnedProjects.open')}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Pinned_Projects;

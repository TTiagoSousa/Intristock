import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useCompany } from "../../../../Contexts/Company_Context";
import { useAlert } from "../../../../Contexts/Alert_Context";
import { useBreadcrumbSegmentLabel } from "../../../../Contexts/Breadcrumb_Context";
import { getErrorMessage } from "../../../../Hooks/useAsyncRequest";
import { useProjects } from "../../../../Hooks/Projects/useProjects";
import type { Project_Summary } from "../../../../Hooks/Projects/projectTypes";
import Simple_Button from "../../../../Components/Buttons/Simple_Button/Simple_Button";
import Page_Notice from "../../../../Components/Page_Notice/Page_Notice";
import { activateOnKey } from "../../../../utils/rowKeyboard";
import * as Icon from "../../../../Imports/icons";
import Project_Form_Popover from "./Project_Form_Popover";
import "./Company_Projects.scss";

/**
 * Os projetos da empresa (módulo `projects`): os que a pessoa vê (o dono todos, os
 * outros os de que são membros), com o prefixo, as tarefas abertas e o papel. Cada
 * linha abre o quadro; a estrela fixa o projeto no painel pessoal.
 */
const Company_Projects = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const { company, activeModules, can, loading: loadingCompany } = useCompany();
  const { projects, loading, error, create, setPinned } = useProjects(
    company?.id,
  );
  const [creating, setCreating] = useState(false);

  useBreadcrumbSegmentLabel(slug, company?.name);

  if (loadingCompany || !company) {
    return (
      <div className="Company_Projects">
        <span className="Empty_Message">
          {loadingCompany ? t("common.loading") : t("companies.notFound")}
        </span>
      </div>
    );
  }

  if (!activeModules.some((item) => item.module.name === "projects")) {
    return (
      <Page_Notice
        title={t("projects.moduleOff")}
        text={t("projects.moduleOffText")}
        actionText={t("projects.moduleOffLink")}
        actionPath={`/Companies/${company.slug}/modulos`}
      />
    );
  }

  const open = (project: Project_Summary) =>
    navigate(`/Companies/${company.slug}/projetos/${project.id}`);

  const togglePin = async (project: Project_Summary) => {
    try {
      await setPinned(project.id, !project.pinned);
    } catch (reason) {
      setAlert({ open: true, type: "error", message: getErrorMessage(reason) });
    }
  };

  return (
    <div className="Company_Projects">
      <div className="Page_Head">
        <div>
          <h1>{t("projects.title")}</h1>
          <div className="Page_Head_Sub">{t("projects.subtitle")}</div>
        </div>
        {can("projects.create") && (
          <div className="Page_Head_Actions">
            <Simple_Button
              text={t("projects.list.newProject")}
              onClick={() => setCreating(true)}
              auto
            />
          </div>
        )}
      </div>

      <div className="Page_Card Projects_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t("projects.list.cardTitle")}</span>
            <span className="Card_Subtitle">
              {loading
                ? "\u00a0"
                : t("projects.list.count", { count: projects.length })}
            </span>
          </div>
        </div>
        {loading ? (
          <span className="Empty_Message">{t("common.loading")}</span>
        ) : error ? (
          <span className="Empty_Message">{error}</span>
        ) : projects.length === 0 ? (
          <div className="Card_Body">
            <div className="Empty_State">
              <span className="Empty_State_Title">
                {t("projects.list.emptyTitle")}
              </span>
              <span className="Empty_State_Text">
                {t("projects.list.emptyText")}
              </span>
            </div>
          </div>
        ) : (
          <div className="Page_Table_Scroll">
            <table className="Page_Table">
              <thead>
                <tr>
                  <th className="Col_Pin" />
                  <th>{t("projects.list.name")}</th>
                  <th>{t("projects.list.software")}</th>
                  <th className="Right">{t("projects.list.openTasks")}</th>
                  <th>{t("projects.list.role")}</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((project) => (
                  <tr
                    key={project.id}
                    className={`Clickable${project.archivedAt ? " Archived" : ""}`}
                    tabIndex={0}
                    onKeyDown={activateOnKey}
                    onClick={() => open(project)}
                  >
                    <td className="Col_Pin">
                      <button
                        type="button"
                        className={`Icon_Button Tiny Project_Pin${project.pinned ? " Pinned" : ""}`}
                        aria-pressed={project.pinned}
                        aria-label={t(
                          project.pinned ? "projects.unpin" : "projects.pin",
                        )}
                        title={t(
                          project.pinned ? "projects.unpin" : "projects.pin",
                        )}
                        onClick={(event) => {
                          event.stopPropagation();
                          void togglePin(project);
                        }}
                      >
                        <Icon.Favorite />
                      </button>
                    </td>
                    <td>
                      <div className="Project_Name_Cell">
                        <span
                          className={`Project_Swatch Color_${project.color}`}
                        />
                        <span className="Project_Key">
                          {project.identifier}
                        </span>
                        <span className="Project_Name">{project.name}</span>
                        {project.archivedAt && (
                          <span className="Pill">
                            {t("projects.list.archived")}
                          </span>
                        )}
                      </div>
                      {project.description && (
                        <div className="Project_Sub">{project.description}</div>
                      )}
                    </td>
                    <td>
                      {project.software?.name ?? (
                        <span className="Muted">—</span>
                      )}
                    </td>
                    <td className="Numeric">{project.openTasks}</td>
                    <td>
                      {project.role && (
                        <span className="Pill">
                          {t(`projects.roles.${project.role}`)}
                        </span>
                      )}
                      {(project.roleSource === "owner" ||
                        project.roleSource === "manager") && (
                        <div className="Project_Sub">
                          {t(`projects.roleSource.${project.roleSource}`)}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {creating && (
        <Project_Form_Popover
          companyId={company.id}
          onClose={() => setCreating(false)}
          onCreate={async (input) => {
            const project = await create(input);
            setCreating(false);
            navigate(`/Companies/${company.slug}/projetos/${project.id}`);
          }}
        />
      )}
    </div>
  );
};

export default Company_Projects;

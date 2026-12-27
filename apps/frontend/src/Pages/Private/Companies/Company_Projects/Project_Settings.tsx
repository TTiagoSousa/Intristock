import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import Popover_Shell from "../../../../Components/Popover_Shell/Popover_Shell";
import Confirm_Popover from "../../../../Components/Confirm_Popover/Confirm_Popover";
import Simple_Button from "../../../../Components/Buttons/Simple_Button/Simple_Button";
import Global_Dropdown from "../../../../Components/Inputs/Global_Dropdown/Global_Dropdown";
import Global_Input from "../../../../Components/Inputs/Global_Input/Global_Input";
import { useAlert } from "../../../../Contexts/Alert_Context";
import { useAuth } from "../../../../Contexts/Auth_Context";
import { getErrorMessage } from "../../../../Hooks/useAsyncRequest";
import http from "../../../../Service/httpService";
import {
  PROJECT_ROLES,
  STATE_GROUPS,
  type Project_Detail,
  type Project_Role,
  type Project_State,
  type Project_User,
  type State_Group,
} from "../../../../Hooks/Projects/projectTypes";
import * as Icon from "../../../../Imports/icons";
import Color_Picker from "./Color_Picker";

const SECTIONS = [
  "general",
  "columns",
  "modules",
  "cycles",
  "labels",
  "members",
] as const;
type Section = (typeof SECTIONS)[number];

interface Project_Settings_Props {
  project: Project_Detail;
  base: string;
  companySlug: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

interface Options {
  users: Project_User[];
  software: { id: string; name: string }[];
  ownerId: string;
}

/**
 * As definições de um projeto (admin): geral (nome, prefixo, cor, software, coluna de
 * entrada, arquivar, apagar), colunas, módulos, ciclos, etiquetas e membros com o papel.
 * Cada mudança grava logo (um campo de texto ao sair dele).
 */
const Project_Settings = ({
  project,
  base,
  companySlug,
  onClose,
  onChanged,
}: Project_Settings_Props) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { user } = useAuth();
  const [section, setSection] = useState<Section>("general");
  const [options, setOptions] = useState<Options | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [stateToRemove, setStateToRemove] = useState<Project_State | null>(
    null,
  );
  const [moveTo, setMoveTo] = useState("");

  // Os campos novos de cada secção
  const [newState, setNewState] = useState<{
    name: string;
    group: State_Group;
  }>({ name: "", group: "unstarted" });
  const [newModule, setNewModule] = useState("");
  const [newCycle, setNewCycle] = useState({
    name: "",
    startDate: "",
    endDate: "",
  });
  const [newLabel, setNewLabel] = useState("");
  const [newMember, setNewMember] = useState<{
    userId: string;
    role: Project_Role;
  }>({ userId: "", role: "member" });

  useEffect(() => {
    http
      .get<Options>(`${base}/options`)
      .then((response) => setOptions(response.data))
      .catch(() =>
        setOptions({ users: [], software: [], ownerId: project.ownerId }),
      );
  }, [base, project.ownerId]);

  const run = async (request: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await request();
      await onChanged();
      after?.();
      return true;
    } catch (reason) {
      setAlert({ open: true, type: "error", message: getErrorMessage(reason) });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveProject = (patch: Record<string, unknown>) =>
    run(() => http.patch(base, patch));
  const patchItem = (path: string, patch: Record<string, unknown>) =>
    run(() => http.patch(`${base}/${path}`, patch));

  // Grava um texto obrigatório só se mudou
  const changed = (value: string, current: string) => {
    const next = value.trim();
    return next && next !== current ? next : null;
  };

  const moveState = (index: number, delta: number) => {
    const ids = project.states.map((state) => state.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run(() => http.put(`${base}/states/order`, { ids }));
  };

  const groupOptions = STATE_GROUPS.map((group) => ({
    value: group,
    label: t(`projects.groups.${group}`),
  }));
  const phases = [
    ...new Set(project.states.map((state) => state.phase).filter(Boolean)),
  ] as string[];
  const memberIds = new Set(project.members.map((member) => member.userId));
  const candidates = (options?.users ?? []).filter(
    (item) => !memberIds.has(item.id),
  );
  const removeButton = (
    label: string,
    onClick: () => void,
    disabled = false,
  ) => (
    <button
      type="button"
      className="Icon_Button Tiny"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon.Trash />
    </button>
  );

  const general = () => (
    <div className="Project_Settings_Section">
      <Text_Field
        id="settings-name"
        label={t("projects.form.name")}
        value={project.name}
        maxLength={120}
        onSave={(value) => {
          const name = changed(value, project.name);
          if (name) void saveProject({ name });
        }}
      />
      <Text_Field
        id="settings-identifier"
        label={t("projects.form.identifier")}
        hint={t("projects.settings.identifierHint")}
        value={project.identifier}
        maxLength={6}
        transform={(value) => value.toUpperCase().replace(/[^A-Z0-9]/g, "")}
        onSave={(value) => {
          const identifier = changed(value, project.identifier);
          if (identifier) void saveProject({ identifier });
        }}
      />
      <Text_Field
        id="settings-description"
        label={t("projects.form.description")}
        value={project.description}
        multiline
        onSave={(value) => {
          if (value !== project.description)
            void saveProject({ description: value });
        }}
      />
      <div className="Form_Field">
        <span className="Form_Label">{t("projects.form.color")}</span>
        <Color_Picker
          value={project.color}
          kind="project"
          onChange={(color) => void saveProject({ color })}
        />
      </div>
      <div className="Form_Field">
        <label htmlFor="settings-default-state">
          {t("projects.settings.defaultState")}
        </label>
        <Global_Dropdown
          id="settings-default-state"
          value={project.settings.defaultStateId ?? project.states[0]?.id ?? ""}
          onChange={(value) =>
            void saveProject({ defaultStateId: String(value) })
          }
          options={project.states.map((state) => ({
            value: state.id,
            label: state.name,
          }))}
        />
      </div>
      <div className="Form_Field">
        <label htmlFor="settings-software">{t("projects.form.software")}</label>
        <Global_Dropdown
          id="settings-software"
          value={project.software?.id ?? ""}
          onChange={(value) =>
            void saveProject({ softwareId: String(value) || null })
          }
          options={[
            { value: "", label: t("projects.form.noSoftware") },
            ...(options?.software ?? []).map((item) => ({
              value: item.id,
              label: item.name,
            })),
          ]}
        />
        <span className="Field_Hint">
          {t("projects.settings.softwareHint")}
        </span>
      </div>
      <div className="Project_Settings_Danger">
        <div>
          <strong>
            {t(
              project.archivedAt
                ? "projects.settings.unarchive"
                : "projects.settings.archive",
            )}
          </strong>
          <span className="Field_Hint">
            {t("projects.settings.archiveHint")}
          </span>
        </div>
        <Simple_Button
          text={t(
            project.archivedAt
              ? "projects.settings.unarchive"
              : "projects.settings.archive",
          )}
          variant="Ghost"
          small
          auto
          disabled={busy}
          onClick={() => void saveProject({ archived: !project.archivedAt })}
        />
      </div>
      <div className="Project_Settings_Danger">
        <div>
          <strong>{t("projects.settings.delete")}</strong>
          <span className="Field_Hint">
            {t("projects.settings.deleteHint")}
          </span>
        </div>
        <Simple_Button
          text={t("projects.settings.delete")}
          variant="Danger"
          small
          auto
          onClick={() => setConfirmDelete(true)}
        />
      </div>
    </div>
  );

  const columns = () => (
    <div className="Project_Settings_Section">
      <datalist id="project-phase-options">
        {phases.map((phase) => (
          <option key={phase} value={phase} />
        ))}
      </datalist>
      {project.states.map((state, index) => (
        <div key={state.id} className="Project_Settings_Row Column">
          <Color_Picker
            value={state.color}
            kind="state"
            onChange={(color) =>
              void patchItem(`states/${state.id}`, { color })
            }
          />
          <div className="Project_Settings_Row_Fields">
            <Text_Field
              id={`state-name-${state.id}`}
              label={t("projects.settings.columnName")}
              value={state.name}
              maxLength={60}
              onSave={(value) => {
                const name = changed(value, state.name);
                if (name) void patchItem(`states/${state.id}`, { name });
              }}
            />
            <Text_Field
              id={`state-phase-${state.id}`}
              label={t("projects.settings.phase")}
              value={state.phase ?? ""}
              list="project-phase-options"
              maxLength={40}
              onSave={(value) => {
                if (value.trim() !== (state.phase ?? ""))
                  void patchItem(`states/${state.id}`, {
                    phase: value.trim() || null,
                  });
              }}
            />
            <div className="Form_Field">
              <label htmlFor={`state-group-${state.id}`}>
                {t("projects.settings.group")}
              </label>
              <Global_Dropdown
                id={`state-group-${state.id}`}
                value={state.group}
                options={groupOptions}
                onChange={(group) =>
                  void patchItem(`states/${state.id}`, { group })
                }
              />
            </div>
          </div>
          <div className="Project_Settings_Row_Actions">
            <button
              type="button"
              className="Icon_Button Tiny"
              disabled={index === 0 || busy}
              aria-label={t("projects.settings.moveUp")}
              title={t("projects.settings.moveUp")}
              onClick={() => moveState(index, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="Icon_Button Tiny"
              disabled={index === project.states.length - 1 || busy}
              aria-label={t("projects.settings.moveDown")}
              title={t("projects.settings.moveDown")}
              onClick={() => moveState(index, 1)}
            >
              ↓
            </button>
            {removeButton(
              t("projects.settings.removeColumn"),
              () => {
                setMoveTo(
                  project.states.find((item) => item.id !== state.id)?.id ?? "",
                );
                setStateToRemove(state);
              },
              project.states.length <= 1,
            )}
          </div>
        </div>
      ))}
      <span className="Field_Hint">{t("projects.settings.phaseHint")}</span>
      <div className="Project_Settings_New">
        <Global_Input
          value={newState.name}
          placeholder={t("projects.settings.newColumn")}
          maxLength={60}
          onChange={(event) =>
            setNewState({ ...newState, name: event.target.value })
          }
        />
        <Global_Dropdown
          value={newState.group}
          options={groupOptions}
          onChange={(group) =>
            setNewState({ ...newState, group: group as State_Group })
          }
        />
        <Simple_Button
          text={t("projects.settings.add")}
          small
          auto
          disabled={!newState.name.trim() || busy}
          onClick={() =>
            void run(
              () =>
                http.post(`${base}/states`, {
                  name: newState.name.trim(),
                  group: newState.group,
                }),
              () => setNewState({ name: "", group: newState.group }),
            )
          }
        />
      </div>
    </div>
  );

  const modules = () => (
    <div className="Project_Settings_Section">
      {project.modules.length === 0 && (
        <p className="Muted">{t("projects.modules.emptyText")}</p>
      )}
      {project.modules.map((module) => (
        <div key={module.id} className="Project_Settings_Row">
          <div className="Project_Settings_Row_Fields">
            <Text_Field
              id={`module-name-${module.id}`}
              label={t("projects.settings.moduleName")}
              value={module.name}
              maxLength={80}
              onSave={(value) => {
                const name = changed(value, module.name);
                if (name) void patchItem(`modules/${module.id}`, { name });
              }}
            />
            <Text_Field
              id={`module-description-${module.id}`}
              label={t("projects.form.description")}
              value={module.description}
              onSave={(value) => {
                if (value !== module.description)
                  void patchItem(`modules/${module.id}`, {
                    description: value,
                  });
              }}
            />
          </div>
          {removeButton(
            t("projects.settings.remove"),
            () => void run(() => http.delete(`${base}/modules/${module.id}`)),
          )}
        </div>
      ))}
      <div className="Project_Settings_New">
        <Global_Input
          value={newModule}
          placeholder={t("projects.settings.newModule")}
          maxLength={80}
          onChange={(event) => setNewModule(event.target.value)}
        />
        <Simple_Button
          text={t("projects.settings.add")}
          small
          auto
          disabled={!newModule.trim() || busy}
          onClick={() =>
            void run(
              () => http.post(`${base}/modules`, { name: newModule.trim() }),
              () => setNewModule(""),
            )
          }
        />
      </div>
    </div>
  );

  const cycles = () => (
    <div className="Project_Settings_Section">
      {project.cycles.length === 0 && (
        <p className="Muted">{t("projects.cycles.emptyText")}</p>
      )}
      {project.cycles.map((cycle) => (
        <div key={cycle.id} className="Project_Settings_Row">
          <div className="Project_Settings_Row_Fields">
            <Text_Field
              id={`cycle-name-${cycle.id}`}
              label={t("projects.settings.cycleName")}
              value={cycle.name}
              maxLength={80}
              onSave={(value) => {
                const name = changed(value, cycle.name);
                if (name) void patchItem(`cycles/${cycle.id}`, { name });
              }}
            />
            <div className="Form_Field">
              <label htmlFor={`cycle-start-${cycle.id}`}>
                {t("projects.settings.start")}
              </label>
              <Global_Input
                id={`cycle-start-${cycle.id}`}
                type="date"
                value={cycle.startDate}
                onChange={(event) => {
                  if (event.target.value)
                    void patchItem(`cycles/${cycle.id}`, {
                      startDate: event.target.value,
                    });
                }}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor={`cycle-end-${cycle.id}`}>
                {t("projects.settings.end")}
              </label>
              <Global_Input
                id={`cycle-end-${cycle.id}`}
                type="date"
                value={cycle.endDate}
                onChange={(event) => {
                  if (event.target.value)
                    void patchItem(`cycles/${cycle.id}`, {
                      endDate: event.target.value,
                    });
                }}
              />
            </div>
          </div>
          {removeButton(
            t("projects.settings.remove"),
            () => void run(() => http.delete(`${base}/cycles/${cycle.id}`)),
          )}
        </div>
      ))}
      <div className="Project_Settings_New">
        <Global_Input
          value={newCycle.name}
          placeholder={t("projects.settings.newCycle")}
          maxLength={80}
          onChange={(event) =>
            setNewCycle({ ...newCycle, name: event.target.value })
          }
        />
        <Global_Input
          type="date"
          value={newCycle.startDate}
          onChange={(event) =>
            setNewCycle({ ...newCycle, startDate: event.target.value })
          }
        />
        <Global_Input
          type="date"
          value={newCycle.endDate}
          onChange={(event) =>
            setNewCycle({ ...newCycle, endDate: event.target.value })
          }
        />
        <Simple_Button
          text={t("projects.settings.add")}
          small
          auto
          disabled={
            !newCycle.name.trim() ||
            !newCycle.startDate ||
            !newCycle.endDate ||
            busy
          }
          onClick={() =>
            void run(
              () =>
                http.post(`${base}/cycles`, {
                  ...newCycle,
                  name: newCycle.name.trim(),
                }),
              () => setNewCycle({ name: "", startDate: "", endDate: "" }),
            )
          }
        />
      </div>
    </div>
  );

  const labels = () => {
    const list = project.settings.labels;
    const saveLabels = (next: typeof list) => saveProject({ labels: next });
    return (
      <div className="Project_Settings_Section">
        <span className="Field_Hint">{t("projects.settings.labelsHint")}</span>
        {list.length === 0 && (
          <p className="Muted">{t("projects.settings.noLabels")}</p>
        )}
        {list.map((label, index) => (
          <div key={label.name} className="Project_Settings_Row">
            <span className={`Task_Chip Label Color_${label.color}`}>
              {label.name}
            </span>
            <Color_Picker
              value={label.color}
              kind="project"
              onChange={(color) =>
                void saveLabels(
                  list.map((item, i) =>
                    i === index ? { ...item, color } : item,
                  ),
                )
              }
            />
            {removeButton(
              t("projects.settings.remove"),
              () => void saveLabels(list.filter((_, i) => i !== index)),
            )}
          </div>
        ))}
        <div className="Project_Settings_New">
          <Global_Input
            value={newLabel}
            placeholder={t("projects.settings.newLabel")}
            maxLength={40}
            onChange={(event) => setNewLabel(event.target.value)}
          />
          <Simple_Button
            text={t("projects.settings.add")}
            small
            auto
            disabled={!newLabel.trim() || busy}
            onClick={() =>
              void run(
                () =>
                  http.patch(base, {
                    labels: [
                      ...list,
                      { name: newLabel.trim(), color: list.length % 8 },
                    ],
                  }),
                () => setNewLabel(""),
              )
            }
          />
        </div>
      </div>
    );
  };

  const members = () => (
    <div className="Project_Settings_Section">
      {!memberIds.has(project.ownerId) && (
        <div className="Project_Settings_Row">
          <span className="Project_Member_Name">
            <strong>{t("projects.settings.owner")}</strong>
          </span>
          <span className="Pill Info">{t("projects.roles.admin")}</span>
        </div>
      )}
      {project.roleSource === "manager" && (
        <div className="Project_Settings_Row">
          <span className="Project_Member_Name">
            <strong>{user?.fullName ?? t("projects.roleSource.you")}</strong>
            <span className="Muted">{t("projects.roleSource.manager")}</span>
          </span>
          <span className="Pill Info">{t("projects.roles.admin")}</span>
        </div>
      )}
      {project.members.map((member) => (
        <div key={member.id} className="Project_Settings_Row">
          <div className="Project_Member_Name">
            <strong>{member.user.fullName}</strong>
            <span className="Muted">{member.user.email}</span>
          </div>
          <Global_Dropdown
            value={member.role}
            disabled={member.userId === user?.id}
            onChange={(role) =>
              void patchItem(`members/${member.id}`, { role })
            }
            options={PROJECT_ROLES.map((role) => ({
              value: role,
              label: t(`projects.roles.${role}`),
            }))}
          />
          {removeButton(
            t("projects.settings.removeMember"),
            () => void run(() => http.delete(`${base}/members/${member.id}`)),
            member.userId === user?.id,
          )}
        </div>
      ))}
      <span className="Field_Hint">{t("projects.settings.rolesHint")}</span>
      <div className="Project_Settings_New">
        <Global_Dropdown
          value={newMember.userId}
          placeholder={t("projects.settings.pickUser")}
          searchable
          onChange={(value) =>
            setNewMember({ ...newMember, userId: String(value) })
          }
          options={candidates.map((item) => ({
            value: item.id,
            label: `${item.fullName} · ${item.email}`,
          }))}
        />
        <Global_Dropdown
          value={newMember.role}
          onChange={(role) =>
            setNewMember({ ...newMember, role: role as Project_Role })
          }
          options={PROJECT_ROLES.map((role) => ({
            value: role,
            label: t(`projects.roles.${role}`),
          }))}
        />
        <Simple_Button
          text={t("projects.settings.add")}
          small
          auto
          disabled={!newMember.userId || busy}
          onClick={() =>
            void run(
              () => http.post(`${base}/members`, newMember),
              () => setNewMember({ userId: "", role: newMember.role }),
            )
          }
        />
      </div>
    </div>
  );

  const body = { general, columns, modules, cycles, labels, members }[section];

  return (
    <Popover_Shell onClose={onClose} className="Wide Project_Settings">
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t("projects.settings.title")}</span>
          <span className="Popover_Subtitle">
            {project.identifier} · {project.name}
          </span>
        </div>
        <button
          type="button"
          className="Popover_Close"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          ×
        </button>
      </div>

      <div className="Tabs Project_Settings_Tabs" role="tablist">
        {SECTIONS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={section === item}
            className={section === item ? "Active" : ""}
            onClick={() => setSection(item)}
          >
            {t(`projects.settings.sections.${item}`)}
          </button>
        ))}
      </div>

      <div className="Popover_Body Single_Column Project_Settings_Body">
        {body()}
      </div>

      {confirmDelete && (
        <Confirm_Popover
          title={t("projects.settings.deleteTitle")}
          subtitle={project.name}
          message={t("projects.settings.deleteMessage")}
          confirmText={t("projects.settings.delete")}
          danger
          onClose={() => setConfirmDelete(false)}
          onConfirm={async () => {
            try {
              await http.delete(base);
              navigate(`/Companies/${companySlug}/projetos`);
            } catch (reason) {
              setAlert({
                open: true,
                type: "error",
                message: getErrorMessage(reason),
              });
            }
          }}
        />
      )}

      {stateToRemove && (
        <Confirm_Popover
          title={t("projects.settings.removeColumnTitle")}
          subtitle={stateToRemove.name}
          message={t("projects.settings.removeColumnMessage", {
            target:
              project.states.find((item) => item.id === moveTo)?.name ?? "",
          })}
          confirmText={t("projects.settings.removeColumn")}
          danger
          onClose={() => setStateToRemove(null)}
          onConfirm={async () => {
            await run(
              () =>
                http.delete(`${base}/states/${stateToRemove.id}`, {
                  params: { moveTo: moveTo || undefined },
                }),
              () => setStateToRemove(null),
            );
          }}
        />
      )}
    </Popover_Shell>
  );
};

interface Text_Field_Props {
  id: string;
  label: string;
  value: string;
  hint?: string;
  maxLength?: number;
  multiline?: boolean;
  list?: string;
  transform?: (value: string) => string;
  onSave: (value: string) => void;
}

/** Um campo de texto que grava ao sair dele (ou com Enter, numa linha só). */
const Text_Field = ({
  id,
  label,
  value,
  hint,
  maxLength,
  multiline,
  list,
  transform,
  onSave,
}: Text_Field_Props) => {
  const [draft, setDraft] = useState(value);
  // Gravado (ou mudado por outro): o campo acompanha
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const change = (next: string) => setDraft(transform ? transform(next) : next);

  return (
    <div className="Form_Field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea
          id={id}
          className="Form_Textarea"
          rows={3}
          value={draft}
          onChange={(event) => change(event.target.value)}
          onBlur={() => onSave(draft)}
        />
      ) : (
        <input
          id={id}
          className="Project_Text_Input"
          value={draft}
          maxLength={maxLength}
          list={list}
          onChange={(event) => change(event.target.value)}
          onBlur={() => onSave(draft)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              (event.target as HTMLInputElement).blur();
            }
          }}
        />
      )}
      {hint && <span className="Field_Hint">{hint}</span>}
    </div>
  );
};

export default Project_Settings;

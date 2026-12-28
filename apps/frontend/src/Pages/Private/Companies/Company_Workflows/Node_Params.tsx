import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import type {
  Config_Field,
  Node_Type,
  Workflow_Node,
  Workflow_Options,
} from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import {
  CRON_PRESETS,
  DURATION_UNITS,
  RULE_OPERATORS,
  WEEKDAYS,
  fieldLabel,
  isEmptyValue,
  isValidCron,
  isVisible,
  readCases,
  readDuration,
  readFields,
  readRules,
  readStrings,
  ruleNeedsRight,
  uniquePort,
  type Case_Entry,
  type Rule_Group,
} from './nodeParamsFormat';
import { typeKey } from './workflowFormat';

/** Uma ficha que se pode pôr num campo: `{{n2.taskId}}` e o que é. */
export interface Data_Token {
  token: string;
  label: string;
}

interface Node_Params_Props {
  node: Workflow_Node;
  type: Node_Type | undefined;
  options: Workflow_Options;
  // O workflow aberto (um subworkflow não se chama a si próprio)
  workflowId: string;
  readOnly: boolean;
  // Os campos que o servidor diz estarem por preencher ou inválidos
  problems: string[];
  tokens: Data_Token[];
  onChange: (node: Workflow_Node) => void;
}

const PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent'];

// Os campos comuns a todos os passos menos os gatilhos (`COMMON_FIELDS` do backend)
const STEP_SETTINGS = ['retries', 'retryMinutes', 'timeoutSeconds', 'onFail'];

const textOf = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

// O campo de texto que recebe as fichas: ao entrar nele, passa a ser onde o «Inserir dados» escreve
interface Template_Text_Props {
  id?: string;
  value: string;
  multiline?: boolean;
  rows?: number;
  disabled: boolean;
  maxLength?: number;
  placeholder?: string;
  ariaLabel?: string;
  onChange: (value: string) => void;
  onActivate: (insert: (token: string) => void) => void;
}

const Template_Text = ({
  id,
  value,
  multiline = false,
  rows = 4,
  disabled,
  maxLength,
  placeholder,
  ariaLabel,
  onChange,
  onActivate,
}: Template_Text_Props) => {
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  // Põe a ficha onde está o cursor (o valor lê-se do campo, que é o de agora)
  const insert = (token: string) => {
    const element = multiline ? area.current : input.current;
    const current = element?.value ?? value;
    const start = element?.selectionStart ?? current.length;
    const end = element?.selectionEnd ?? current.length;
    onChange(`${current.slice(0, start)}${token}${current.slice(end)}`);
    const caret = start + token.length;
    requestAnimationFrame(() => {
      const target = multiline ? area.current : input.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(caret, caret);
    });
  };

  return multiline ? (
    <textarea
      ref={area}
      id={id}
      className="Form_Textarea Workflow_Template"
      rows={rows}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-label={ariaLabel}
      disabled={disabled}
      spellCheck={false}
      onFocus={() => onActivate(insert)}
      onChange={(event) => onChange(event.target.value)}
    />
  ) : (
    <div className="Global_Input">
      <input
        ref={input}
        id={id}
        className="Workflow_Template"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={ariaLabel}
        disabled={disabled}
        spellCheck={false}
        onFocus={() => onActivate(insert)}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
};

// O JSON fica no texto enquanto não é válido (sem perder o que se escreve)
const Json_Field = ({
  id,
  value,
  template,
  disabled,
  onChange,
  onActivate,
}: {
  id: string;
  value: unknown;
  template: boolean;
  disabled: boolean;
  onChange: (value: unknown) => void;
  onActivate: (insert: (token: string) => void) => void;
}) => {
  const { t } = useTranslation();
  const [text, setText] = useState(() =>
    typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value, null, 2),
  );
  const [invalid, setInvalid] = useState(false);

  const update = (next: string) => {
    setText(next);
    if (!next.trim()) {
      setInvalid(false);
      onChange(undefined);
      return;
    }
    try {
      onChange(JSON.parse(next));
      setInvalid(false);
    } catch {
      // Com fichas o texto pode não ser JSON até as fichas se trocarem: guarda-se como texto
      if (template) onChange(next);
      setInvalid(!template);
    }
  };

  return (
    <>
      <Template_Text
        id={id}
        value={text}
        multiline
        rows={5}
        disabled={disabled}
        onChange={update}
        onActivate={onActivate}
      />
      {invalid && <span className="Workflow_Field_Error">{t('workflows.params.invalidJson')}</span>}
    </>
  );
};

/**
 * Os campos de um passo, desenhados a partir do que o tipo declara no registo do
 * backend: texto (com as fichas `{{…}}` dos passos de antes), listas, números, sim/não,
 * JSON, durações, horas, dias, cron, pares chave/valor, regras, casos (cada um é uma
 * porta), outro workflow, pessoas, o repositório, o modelo, as categorias (portas) e os
 * campos dos projetos. Respeita o obrigatório, os limites, o `showIf` e o `dependsOn`.
 */
const Node_Params = ({ node, type, options, workflowId, readOnly, problems, tokens, onChange }: Node_Params_Props) => {
  const { t } = useTranslation();
  const key = typeKey(node.type);
  const active = useRef<{ field: string; insert: (token: string) => void } | null>(null);
  const fields = type?.config ?? [];

  const valueOf = (field: Config_Field) => node.config[field.key] ?? field.default;
  const set = (fieldKey: string, value: unknown) =>
    onChange({ ...node, config: { ...node.config, [fieldKey]: value } });
  const fieldId = (fieldKey: string) => `workflow-field-${node.id}-${fieldKey}`;
  const activate = (fieldKey: string) => (insert: (token: string) => void) => {
    active.current = { field: fieldKey, insert };
  };

  const label = (fieldKey: string) => fieldLabel(t, node.type, fieldKey);
  const hint = (fieldKey: string) => t(`workflows.nodes.${key}.fields.${fieldKey}.hint`, { defaultValue: '' });
  // Uma opção vazia é «qualquer» (sem filtro)
  const optionLabel = (fieldKey: string, option: string) =>
    option === ''
      ? t('workflows.params.any')
      : t(`workflows.nodes.${key}.options.${fieldKey}.${option}`, {
          defaultValue: t(`workflows.options.${fieldKey}.${option}`, { defaultValue: option }),
        });

  const segmented = (value: string, choices: { value: string; label: string }[], change: (value: string) => void) => (
    <div className="Tabs Workflow_Segmented" role="group">
      {choices.map((choice) => (
        <button
          key={choice.value}
          type="button"
          className={choice.value === value ? 'Active' : ''}
          aria-pressed={choice.value === value}
          disabled={readOnly}
          onClick={() => change(choice.value)}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );

  const removeButton = (onClick: () => void) =>
    !readOnly && (
      <button
        type="button"
        className="Icon_Button Tiny Workflow_Row_Remove"
        aria-label={t('workflows.params.remove')}
        title={t('workflows.params.remove')}
        onClick={onClick}
      >
        <Icon.Close />
      </button>
    );

  const addButton = (text: string, onClick: () => void) =>
    !readOnly && (
      <button type="button" className="Workflow_Add_Row" onClick={onClick}>
        <Icon.Plus />
        {text}
      </button>
    );

  // --- as regras (uma condição) e os casos -----------------------------------

  const rulesEditor = (fieldKey: string, group: Rule_Group, change: (group: Rule_Group) => void) => (
    <div className="Workflow_Rules">
      {segmented(
        group.match,
        ['all', 'any'].map((value) => ({ value, label: t(`workflows.params.match.${value}`) })),
        (match) => change({ ...group, match: match as Rule_Group['match'] }),
      )}
      {group.rules.map((rule, index) => (
        <div key={index} className="Workflow_Rule">
          <Template_Text
            value={rule.left}
            disabled={readOnly}
            placeholder={t('workflows.params.left')}
            ariaLabel={t('workflows.params.left')}
            onChange={(left) =>
              change({ ...group, rules: group.rules.map((item, at) => (at === index ? { ...item, left } : item)) })
            }
            onActivate={activate(fieldKey)}
          />
          <Global_Dropdown
            value={rule.operator}
            disabled={readOnly}
            onChange={(operator) =>
              change({
                ...group,
                rules: group.rules.map((item, at) => (at === index ? { ...item, operator: String(operator) } : item)),
              })
            }
            options={RULE_OPERATORS.map((operator) => ({
              value: operator,
              label: t(`workflows.operators.${operator}`, { defaultValue: operator }),
            }))}
          />
          {ruleNeedsRight(rule.operator) ? (
            <Template_Text
              value={rule.right}
              disabled={readOnly}
              placeholder={t('workflows.params.right')}
              ariaLabel={t('workflows.params.right')}
              onChange={(right) =>
                change({ ...group, rules: group.rules.map((item, at) => (at === index ? { ...item, right } : item)) })
              }
              onActivate={activate(fieldKey)}
            />
          ) : (
            <span />
          )}
          {removeButton(() => change({ ...group, rules: group.rules.filter((_, at) => at !== index) }))}
        </div>
      ))}
      {addButton(t('workflows.params.addRule'), () =>
        change({ ...group, rules: [...group.rules, { left: '', operator: 'equals', right: '' }] }),
      )}
    </div>
  );

  const casesEditor = (field: Config_Field) => {
    const cases = readCases(valueOf(field));
    const commit = (next: Case_Entry[]) => set(field.key, next);
    return (
      <div className="Workflow_Cases">
        {cases.map((entry, index) => (
          <div key={index} className="Workflow_Case">
            <div className="Workflow_Case_Head">
              <Global_Input
                value={entry.port}
                disabled={readOnly}
                maxLength={40}
                placeholder={t('workflows.params.caseName')}
                ariaLabel={t('workflows.params.caseName')}
                onChange={(event) =>
                  commit(cases.map((item, at) => (at === index ? { ...item, port: event.target.value } : item)))
                }
              />
              {removeButton(() => commit(cases.filter((_, at) => at !== index)))}
            </div>
            {rulesEditor(field.key, entry, (group) =>
              commit(cases.map((item, at) => (at === index ? { ...item, ...group } : item))),
            )}
          </div>
        ))}
        {addButton(t('workflows.params.addCase'), () =>
          commit([
            ...cases,
            {
              port: uniquePort(
                t('workflows.params.caseDefault'),
                cases.map((item) => item.port),
              ),
              match: 'all',
              rules: [{ left: '', operator: 'equals', right: '' }],
            },
          ]),
        )}
      </div>
    );
  };

  // --- cada tipo de campo ----------------------------------------------------

  const renderField = (field: Config_Field): ReactNode => {
    const value = valueOf(field);
    const id = fieldId(field.key);
    const dependency = field.dependsOn ? node.config[field.dependsOn] : undefined;
    const blocked = Boolean(field.dependsOn) && field.kind !== 'state' && isEmptyValue(dependency);

    switch (field.kind) {
      case 'text':
        return field.template ? (
          <Template_Text
            id={id}
            value={textOf(value)}
            maxLength={field.maxLength}
            disabled={readOnly || blocked}
            onChange={(next) => set(field.key, next)}
            onActivate={activate(field.key)}
          />
        ) : (
          <Global_Input
            id={id}
            value={textOf(value)}
            maxLength={field.maxLength}
            disabled={readOnly || blocked}
            onChange={(event) => set(field.key, event.target.value)}
          />
        );
      case 'textarea':
        return field.template ? (
          <Template_Text
            id={id}
            value={textOf(value)}
            multiline
            maxLength={field.maxLength}
            disabled={readOnly || blocked}
            onChange={(next) => set(field.key, next)}
            onActivate={activate(field.key)}
          />
        ) : (
          <textarea
            id={id}
            className="Form_Textarea"
            rows={4}
            value={textOf(value)}
            maxLength={field.maxLength}
            disabled={readOnly || blocked}
            onChange={(event) => set(field.key, event.target.value)}
          />
        );
      case 'select':
        return (field.options ?? []).length <= 3 && (field.options ?? []).length > 1 ? (
          segmented(
            textOf(value),
            (field.options ?? []).map((option) => ({ value: option, label: optionLabel(field.key, option) })),
            (next) => set(field.key, next),
          )
        ) : (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly || blocked}
            onChange={(next) => set(field.key, String(next))}
            options={(field.options ?? []).map((option) => ({ value: option, label: optionLabel(field.key, option) }))}
          />
        );
      case 'number':
        return (
          <Global_Input
            id={id}
            type="number"
            min={field.min}
            max={field.max}
            step={1}
            value={value === undefined || value === null ? '' : String(value)}
            disabled={readOnly || blocked}
            onChange={(event) => set(field.key, event.target.value === '' ? null : Number(event.target.value))}
          />
        );
      case 'boolean':
        return (
          <div className="Workflow_Boolean">
            <button
              id={id}
              type="button"
              role="switch"
              aria-checked={value === true}
              aria-label={label(field.key)}
              className={`Switch${value === true ? ' On' : ''}`}
              disabled={readOnly || blocked}
              onClick={() => set(field.key, value !== true)}
            />
            <span>{t(value === true ? 'workflows.params.yes' : 'workflows.params.no')}</span>
          </div>
        );
      case 'json':
        return (
          <Json_Field
            key={node.id}
            id={id}
            value={value}
            template={Boolean(field.template)}
            disabled={readOnly || blocked}
            onChange={(next) => set(field.key, next)}
            onActivate={activate(field.key)}
          />
        );
      case 'duration': {
        const duration = readDuration(value);
        return (
          <div className="Workflow_Inline">
            <Global_Input
              id={id}
              type="number"
              min={field.min ?? 1}
              max={field.max}
              step={1}
              value={duration.amount === null ? '' : String(duration.amount)}
              disabled={readOnly || blocked}
              onChange={(event) =>
                set(field.key, {
                  ...duration,
                  amount: event.target.value === '' ? null : Number(event.target.value),
                })
              }
            />
            <Global_Dropdown
              value={duration.unit}
              disabled={readOnly || blocked}
              onChange={(unit) => set(field.key, { ...duration, unit: String(unit) })}
              options={DURATION_UNITS.map((unit) => ({ value: unit, label: t(`workflows.params.units.${unit}`) }))}
            />
          </div>
        );
      }
      case 'times': {
        const times = readStrings(value);
        return (
          <div className="Workflow_List">
            {times.map((time, index) => (
              <div key={index} className="Workflow_List_Row">
                <Global_Input
                  type="time"
                  value={time}
                  disabled={readOnly}
                  ariaLabel={label(field.key)}
                  onChange={(event) =>
                    set(
                      field.key,
                      times.map((item, at) => (at === index ? event.target.value : item)),
                    )
                  }
                />
                {removeButton(() =>
                  set(
                    field.key,
                    times.filter((_, at) => at !== index),
                  ),
                )}
              </div>
            ))}
            {addButton(t('workflows.params.addTime'), () => set(field.key, [...times, '09:00']))}
          </div>
        );
      }
      case 'days': {
        const days = Array.isArray(value) ? value.filter((day): day is number => typeof day === 'number') : [];
        return (
          <div className="Workflow_Days" role="group" aria-label={label(field.key)}>
            {WEEKDAYS.map((day) => {
              const on = days.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  className={`Workflow_Day${on ? ' On' : ''}`}
                  aria-pressed={on}
                  disabled={readOnly}
                  title={t(`workflows.params.weekdays.${day}`)}
                  onClick={() =>
                    set(
                      field.key,
                      on ? days.filter((item) => item !== day) : [...days, day].sort((first, second) => first - second),
                    )
                  }
                >
                  {t(`workflows.params.weekdaysShort.${day}`)}
                </button>
              );
            })}
          </div>
        );
      }
      case 'cron': {
        const cron = textOf(value);
        return (
          <div className="Workflow_Cron">
            <Global_Input
              id={id}
              value={cron}
              disabled={readOnly}
              placeholder="0 9 * * 1-5"
              onChange={(event) => set(field.key, event.target.value)}
            />
            <Global_Dropdown
              value=""
              disabled={readOnly}
              placeholder={t('workflows.params.cronPresets')}
              onChange={(next) => set(field.key, String(next))}
              options={CRON_PRESETS.map((preset) => ({
                value: preset.value,
                label: `${t(`workflows.params.cron.${preset.key}`)} · ${preset.value}`,
              }))}
            />
            {cron && !isValidCron(cron) && (
              <span className="Workflow_Field_Error">{t('workflows.params.invalidCron')}</span>
            )}
          </div>
        );
      }
      case 'fields': {
        const entries = readFields(value);
        return (
          <div className="Workflow_List">
            {entries.map((entry, index) => (
              <div key={index} className="Workflow_Pair">
                <Global_Input
                  value={entry.key}
                  disabled={readOnly}
                  placeholder={t('workflows.params.key')}
                  ariaLabel={t('workflows.params.key')}
                  onChange={(event) =>
                    set(
                      field.key,
                      entries.map((item, at) => (at === index ? { ...item, key: event.target.value } : item)),
                    )
                  }
                />
                <Template_Text
                  value={entry.value}
                  disabled={readOnly}
                  placeholder={t('workflows.params.value')}
                  ariaLabel={t('workflows.params.value')}
                  onChange={(next) =>
                    set(
                      field.key,
                      entries.map((item, at) => (at === index ? { ...item, value: next } : item)),
                    )
                  }
                  onActivate={activate(field.key)}
                />
                {removeButton(() =>
                  set(
                    field.key,
                    entries.filter((_, at) => at !== index),
                  ),
                )}
              </div>
            ))}
            {addButton(t('workflows.params.addField'), () => set(field.key, [...entries, { key: '', value: '' }]))}
          </div>
        );
      }
      case 'rules':
        return rulesEditor(field.key, readRules(value), (group) => set(field.key, group));
      case 'cases':
        return casesEditor(field);
      case 'categories': {
        const categories = readStrings(value);
        return (
          <div className="Workflow_List">
            {categories.map((category, index) => (
              <div key={index} className="Workflow_List_Row">
                <Global_Input
                  value={category}
                  disabled={readOnly}
                  maxLength={40}
                  ariaLabel={label(field.key)}
                  onChange={(event) =>
                    set(
                      field.key,
                      categories.map((item, at) => (at === index ? event.target.value : item)),
                    )
                  }
                />
                {removeButton(() =>
                  set(
                    field.key,
                    categories.filter((_, at) => at !== index),
                  ),
                )}
              </div>
            ))}
            {addButton(t('workflows.params.addCategory'), () =>
              set(field.key, [...categories, uniquePort(t('workflows.params.categoryDefault'), categories)]),
            )}
          </div>
        );
      }
      case 'workflow': {
        const workflows = (options.workflows ?? []).filter((item) => item.id !== workflowId);
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            searchable
            placeholder={workflows.length ? t('workflows.params.pickWorkflow') : t('workflows.params.noWorkflows')}
            onChange={(next) => set(field.key, String(next))}
            options={workflows.map((item) => ({ value: item.id, label: item.name }))}
          />
        );
      }
      case 'users': {
        const chosen = readStrings(value);
        const members = (options.members ?? []).map((member) => ({
          id: member.id,
          name: member.name ?? member.fullName ?? member.email ?? member.id,
        }));
        return (
          <div className="Workflow_Users">
            {chosen.length > 0 && (
              <div className="Workflow_Chips">
                {chosen.map((memberId) => (
                  <span key={memberId} className="Workflow_Chip">
                    {members.find((member) => member.id === memberId)?.name ?? t('workflows.params.unknownMember')}
                    {!readOnly && (
                      <button
                        type="button"
                        aria-label={t('workflows.params.remove')}
                        onClick={() =>
                          set(
                            field.key,
                            chosen.filter((item) => item !== memberId),
                          )
                        }
                      >
                        <Icon.Close />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
            {!readOnly && (
              <Global_Dropdown
                id={id}
                value=""
                searchable
                placeholder={members.length ? t('workflows.params.addPerson') : t('workflows.params.noMembers')}
                onChange={(next) => set(field.key, [...chosen, String(next)])}
                options={members
                  .filter((member) => !chosen.includes(member.id))
                  .map((member) => ({ value: member.id, label: member.name }))}
              />
            )}
          </div>
        );
      }
      case 'githubRepo': {
        const repos =
          options.githubRepos ?? options.repositories.map(({ id: repoId, fullName }) => ({ id: repoId, fullName }));
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            searchable
            placeholder={repos.length ? t('workflows.fields.pickRepository') : t('workflows.params.noGithubRepos')}
            onChange={(next) => set(field.key, String(next))}
            options={repos.map((repo) => ({ value: repo.id, label: repo.fullName }))}
          />
        );
      }
      case 'model':
        return field.options?.length ? (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            onChange={(next) => set(field.key, String(next))}
            options={field.options.map((option) => ({
              value: option,
              label: t(`workflows.models.${option}`, { defaultValue: option }),
            }))}
          />
        ) : (
          <Global_Input
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            onChange={(event) => set(field.key, event.target.value)}
          />
        );
      case 'priority':
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value) || 'none'}
            disabled={readOnly}
            onChange={(next) => set(field.key, String(next))}
            options={PRIORITIES.map((option) => ({ value: option, label: t(`workflows.priority.${option}`) }))}
          />
        );
      case 'repository':
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            placeholder={
              options.repositories.length ? t('workflows.fields.pickRepository') : t('workflows.fields.noRepositories')
            }
            onChange={(next) => set(field.key, String(next))}
            options={options.repositories.map((repository) => ({
              value: repository.id,
              label: repository.watched
                ? repository.fullName
                : `${repository.fullName} · ${t('workflows.fields.notWatched')}`,
            }))}
          />
        );
      case 'project': {
        // Mudar de projeto limpa as colunas que dependem dele
        const dependents = fields.filter(
          (item) => item.kind === 'state' && (item.dependsOn ?? 'projectId') === field.key,
        );
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            searchable={options.projects.length > 8}
            placeholder={options.projects.length ? t('workflows.fields.pickProject') : t('workflows.fields.noProjects')}
            onChange={(next) =>
              onChange({
                ...node,
                config: {
                  ...node.config,
                  [field.key]: String(next),
                  ...Object.fromEntries(dependents.map((item) => [item.key, ''])),
                },
              })
            }
            options={options.projects.map((project) => ({
              value: project.id,
              label: `${project.identifier} · ${project.name}`,
            }))}
          />
        );
      }
      case 'state': {
        const project = options.projects.find((item) => item.id === node.config[field.dependsOn ?? 'projectId']);
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly || !project}
            placeholder={project ? undefined : t('workflows.params.pickProjectFirst')}
            onChange={(next) => set(field.key, String(next))}
            options={[
              ...(field.required ? [] : [{ value: '', label: t('workflows.fields.defaultState') }]),
              ...(project?.states ?? []).map((state) => ({ value: state.id, label: state.name })),
            ]}
          />
        );
      }
      case 'labels':
        return (
          <Global_Input
            id={id}
            value={Array.isArray(value) ? value.join(', ') : textOf(value)}
            disabled={readOnly}
            placeholder={t('workflows.fields.labelsPlaceholder')}
            onChange={(event) =>
              set(
                field.key,
                event.target.value
                  .split(',')
                  .map((item) => item.trimStart())
                  .filter((item, index, list) => item || index === list.length - 1),
              )
            }
          />
        );
      default:
        return (
          <Global_Input
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            onChange={(event) => set(field.key, event.target.value)}
          />
        );
    }
  };

  // O «Inserir dados» de um campo: no sítio onde se estava a escrever nele, senão no fim
  const tokenPicker = (field: Config_Field) => {
    if (!field.template || readOnly || !tokens.length) return null;
    const append = (token: string) => {
      const value = valueOf(field);
      if (field.kind === 'text' || field.kind === 'textarea' || field.kind === 'json')
        set(field.key, `${typeof value === 'string' ? value : ''}${token}`);
    };
    return (
      <div className="Workflow_Insert">
        <Global_Dropdown
          value=""
          searchable
          maxVisibleOptions={8}
          placeholder={t('workflows.params.insertData')}
          onChange={(token) => {
            if (active.current?.field === field.key) active.current.insert(String(token));
            else append(String(token));
          }}
          options={tokens.map((item) => ({ value: item.token, label: `${item.label} · ${item.token}` }))}
        />
      </div>
    );
  };

  const visible = fields.filter((field) => isVisible(field, node.config, fields));
  if (!visible.length) return <p className="Muted Workflow_Params_Empty">{t('workflows.params.nothing')}</p>;

  const renderRow = (field: Config_Field) => {
    const missing = field.required && isEmptyValue(valueOf(field));
    const invalid = problems.includes(field.key);
    const help = hint(field.key);
    const labelled = !['days', 'rules', 'cases', 'fields', 'times', 'categories', 'users', 'boolean'].includes(
      field.kind,
    );
    return (
      <div key={field.key} className={`Workflow_Field${invalid || missing ? ' Invalid' : ''}`}>
        {labelled ? (
          <label htmlFor={fieldId(field.key)}>
            {label(field.key)}
            {field.required && <span className="Workflow_Required"> *</span>}
          </label>
        ) : (
          <span className="Workflow_Field_Label">
            {label(field.key)}
            {field.required && <span className="Workflow_Required"> *</span>}
          </span>
        )}
        {renderField(field)}
        {tokenPicker(field)}
        {help && <span className="Workflow_Field_Hint">{help}</span>}
        {field.kind === 'number' && (field.min !== undefined || field.max !== undefined) && (
          <span className="Workflow_Field_Hint">
            {t('workflows.params.between', { min: field.min ?? '—', max: field.max ?? '—' })}
          </span>
        )}
        {(invalid || missing) && (
          <span className="Workflow_Field_Error">
            {missing ? t('workflows.params.required') : t('workflows.editor.fieldProblem')}
          </span>
        )}
      </div>
    );
  };

  // As tentativas, o limite de tempo e o que fazer numa falha ficam à parte (todos os passos os têm)
  const main = visible.filter((field) => !STEP_SETTINGS.includes(field.key));
  const advanced = visible.filter((field) => STEP_SETTINGS.includes(field.key));
  return (
    <div className="Workflow_Params">
      {main.map(renderRow)}
      {main.length === 0 && <p className="Muted Workflow_Params_Empty">{t('workflows.params.nothing')}</p>}
      {advanced.length > 0 && (
        <details className="Workflow_Params_Advanced">
          <summary>{t('workflows.params.advanced')}</summary>
          <div className="Workflow_Params">{advanced.map(renderRow)}</div>
        </details>
      )}
    </div>
  );
};

export default Node_Params;

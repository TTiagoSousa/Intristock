import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import type {
  Config_Field,
  Node_Type,
  Workflow_Node,
  Workflow_Options,
} from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import { defaultConfig, isTrigger, templateTokens, typeKey } from './workflowFormat';

interface Node_Config_Panel_Props {
  node: Workflow_Node;
  types: Node_Type[];
  options: Workflow_Options;
  triggerType: string | undefined;
  readOnly: boolean;
  problems: string[];
  onChange: (node: Workflow_Node) => void;
  onRemove: () => void;
  onClose: () => void;
}

const PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent'];

const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

/**
 * A configuração do nó escolhido: o nome, o tipo do gatilho e os campos que o tipo
 * declara no registo (texto com fichas, listas, o repositório, o projeto e a coluna).
 */
const Node_Config_Panel = ({
  node,
  types,
  options,
  triggerType,
  readOnly,
  problems,
  onChange,
  onRemove,
  onClose,
}: Node_Config_Panel_Props) => {
  const { t } = useTranslation();
  const type = types.find((item) => item.type === node.type);
  const trigger = isTrigger(node.type);
  const tokens = templateTokens(triggerType);

  const set = (key: string, value: unknown) => onChange({ ...node, config: { ...node.config, [key]: value } });

  const fieldId = (field: Config_Field) => `workflow-field-${node.id}-${field.key}`;

  const renderField = (field: Config_Field) => {
    const value = node.config[field.key];
    const id = fieldId(field);
    switch (field.kind) {
      case 'textarea':
        return (
          <textarea
            id={id}
            className="Form_Textarea"
            rows={5}
            value={textOf(value)}
            maxLength={field.maxLength}
            disabled={readOnly}
            onChange={(event) => set(field.key, event.target.value)}
          />
        );
      case 'select':
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            onChange={(next) => set(field.key, String(next))}
            options={(field.options ?? []).map((option) => ({
              value: option,
              label: t(`workflows.options.${field.key}.${option}`),
            }))}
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
      case 'project':
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly}
            placeholder={options.projects.length ? t('workflows.fields.pickProject') : t('workflows.fields.noProjects')}
            onChange={(next) =>
              onChange({ ...node, config: { ...node.config, [field.key]: String(next), stateId: '' } })
            }
            options={options.projects.map((project) => ({
              value: project.id,
              label: `${project.identifier} · ${project.name}`,
            }))}
          />
        );
      case 'state': {
        const project = options.projects.find((item) => item.id === node.config[field.dependsOn ?? 'projectId']);
        return (
          <Global_Dropdown
            id={id}
            value={textOf(value)}
            disabled={readOnly || !project}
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
            value={Array.isArray(value) ? value.join(', ') : ''}
            disabled={readOnly}
            placeholder={t('workflows.fields.labelsPlaceholder')}
            onChange={(event) =>
              set(
                field.key,
                event.target.value
                  .split(',')
                  .map((label) => label.trimStart())
                  .filter((label, index, list) => label || index === list.length - 1),
              )
            }
          />
        );
      default:
        return (
          <Global_Input
            id={id}
            value={textOf(value)}
            maxLength={field.maxLength}
            disabled={readOnly}
            onChange={(event) => set(field.key, event.target.value)}
          />
        );
    }
  };

  return (
    <aside className="Card Workflow_Config" aria-label={t('workflows.editor.config')}>
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">
            {t(`workflows.nodes.${typeKey(node.type)}.label`, { defaultValue: node.type })}
          </span>
          <span className="Card_Subtitle">{t(`workflows.nodes.${typeKey(node.type)}.hint`, { defaultValue: '' })}</span>
        </div>
        <button
          type="button"
          className="Icon_Button Tiny Workflow_Config_Close"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <Icon.Close />
        </button>
      </div>

      <div className="Workflow_Config_Body">
        <div className="Workflow_Field">
          <label htmlFor={`workflow-name-${node.id}`}>{t('workflows.fields.name')}</label>
          <Global_Input
            id={`workflow-name-${node.id}`}
            value={node.name}
            maxLength={80}
            disabled={readOnly}
            onChange={(event) => onChange({ ...node, name: event.target.value })}
          />
        </div>

        {trigger && (
          <div className="Workflow_Field">
            <label htmlFor={`workflow-trigger-${node.id}`}>{t('workflows.fields.trigger')}</label>
            <Global_Dropdown
              id={`workflow-trigger-${node.id}`}
              value={node.type}
              disabled={readOnly}
              onChange={(next) => {
                const nextType = types.find((item) => item.type === next);
                onChange({ ...node, type: String(next), config: defaultConfig(nextType) });
              }}
              options={types
                .filter((item) => item.category === 'trigger')
                .map((item) => ({ value: item.type, label: t(`workflows.nodes.${typeKey(item.type)}.label`) }))}
            />
          </div>
        )}

        {(type?.config ?? []).map((field) => (
          <div key={field.key} className={`Workflow_Field${problems.includes(field.key) ? ' Invalid' : ''}`}>
            <label htmlFor={fieldId(field)}>
              {t(`workflows.fields.${field.key}`)}
              {field.required && <span className="Workflow_Required"> *</span>}
            </label>
            {renderField(field)}
            {field.template && !readOnly && (
              <div className="Workflow_Tokens">
                <span className="Workflow_Tokens_Label">{t('workflows.fields.tokens')}</span>
                {tokens.map((token) => (
                  <button
                    key={token}
                    type="button"
                    className="Workflow_Token"
                    onClick={() => set(field.key, `${textOf(node.config[field.key])}{{${token}}}`)}
                  >
                    {`{{${token}}}`}
                  </button>
                ))}
              </div>
            )}
            {problems.includes(field.key) && (
              <span className="Workflow_Field_Error">{t('workflows.editor.fieldProblem')}</span>
            )}
          </div>
        ))}
      </div>

      {!trigger && !readOnly && (
        <div className="Card_Footer">
          <Simple_Button text={t('workflows.editor.removeNode')} variant="Danger" small auto onClick={onRemove} />
        </div>
      )}
    </aside>
  );
};

export default Node_Config_Panel;

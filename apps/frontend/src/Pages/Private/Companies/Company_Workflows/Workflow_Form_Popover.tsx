import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import type { New_Workflow } from '../../../../Hooks/Workflows/useWorkflows';
import type { Node_Type, Workflow_Options } from '../../../../Hooks/Workflows/workflowTypes';
import { typeKey } from './workflowFormat';

interface Workflow_Form_Popover_Props {
  types: Node_Type[];
  options: Workflow_Options;
  onClose: () => void;
  onCreate: (input: New_Workflow) => Promise<unknown>;
}

/** Um workflow novo: o nome, o gatilho com que começa e, para filtrar, o software e o projeto. */
const Workflow_Form_Popover = ({ types, options, onClose, onCreate }: Workflow_Form_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [trigger, setTrigger] = useState('trigger.manual');
  const [softwareId, setSoftwareId] = useState('');
  const [projectId, setProjectId] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        description: description.trim() || undefined,
        trigger,
        softwareId: softwareId || undefined,
        projectId: projectId || undefined,
      });
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
      setSaving(false);
    }
  };

  return (
    <Popover_Shell
      onClose={onClose}
      className="Narrow"
      as="form"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('workflows.form.title')}</span>
          <span className="Popover_Subtitle">{t('workflows.form.subtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="workflow-name">{t('workflows.form.name')}</label>
          <Global_Input
            id="workflow-name"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="workflow-description">{t('workflows.form.description')}</label>
          <textarea
            id="workflow-description"
            className="Form_Textarea"
            rows={3}
            value={description}
            maxLength={2000}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="workflow-trigger">{t('workflows.form.trigger')}</label>
          <Global_Dropdown
            id="workflow-trigger"
            value={trigger}
            onChange={(value) => setTrigger(String(value))}
            options={types
              .filter((type) => type.category === 'trigger')
              .map((type) => ({ value: type.type, label: t(`workflows.nodes.${typeKey(type.type)}.title`, { defaultValue: type.type }) }))}
          />
        </div>
        {options.software.length > 0 && (
          <div className="Form_Field">
            <label htmlFor="workflow-software">{t('workflows.form.software')}</label>
            <Global_Dropdown
              id="workflow-software"
              value={softwareId}
              onChange={(value) => setSoftwareId(String(value))}
              options={[
                { value: '', label: t('workflows.settings.none') },
                ...options.software.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          </div>
        )}
        {options.projects.length > 0 && (
          <div className="Form_Field">
            <label htmlFor="workflow-project">{t('workflows.form.project')}</label>
            <Global_Dropdown
              id="workflow-project"
              value={projectId}
              onChange={(value) => setProjectId(String(value))}
              options={[
                { value: '', label: t('workflows.settings.none') },
                ...options.projects.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          </div>
        )}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button text={t('workflows.form.create')} type="submit" disabled={!name.trim() || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Workflow_Form_Popover;

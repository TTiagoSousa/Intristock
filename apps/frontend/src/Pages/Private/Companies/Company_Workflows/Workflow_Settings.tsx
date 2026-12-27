import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import type { Workflow_Changes } from '../../../../Hooks/Workflows/useWorkflow';
import type { Workflow_Detail, Workflow_Options } from '../../../../Hooks/Workflows/workflowTypes';

interface Workflow_Settings_Props {
  workflow: Workflow_Detail;
  options: Workflow_Options;
  onSave: (changes: Workflow_Changes) => Promise<unknown>;
}

/**
 * As definições (editor): o nome e a descrição, o software e o projeto a que pertence
 * (só para filtrar), quantas execuções correm ao mesmo tempo, quantos dias se guardam
 * e o que fazer com um erro sem a porta de erro ligada.
 */
const Workflow_Settings = ({ workflow, options, onSave }: Workflow_Settings_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const readOnly = !workflow.can.edit;
  const [name, setName] = useState(workflow.name);
  const [description, setDescription] = useState(workflow.description);
  const [softwareId, setSoftwareId] = useState(workflow.software?.id ?? '');
  const [projectId, setProjectId] = useState(workflow.project?.id ?? '');
  const [maxParallel, setMaxParallel] = useState(String(workflow.maxParallel));
  const [retentionDays, setRetentionDays] = useState(String(workflow.settings.retentionDays));
  const [onError, setOnError] = useState(workflow.settings.onError);
  const [saving, setSaving] = useState(false);

  const parallel = Number(maxParallel);
  const retention = Number(retentionDays);
  const valid =
    name.trim() &&
    Number.isInteger(parallel) &&
    parallel >= 1 &&
    parallel <= 10 &&
    Number.isInteger(retention) &&
    retention >= 1 &&
    retention <= 365;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        softwareId: softwareId || null,
        projectId: projectId || null,
        maxParallel: parallel,
        settings: { retentionDays: retention, onError },
      });
      setAlert({ open: true, type: 'success', message: t('workflows.settings.saved') });
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
    } finally {
      setSaving(false);
    }
  };

  const row = (label: string, hint: string, control: ReactNode) => (
    <div className="Setting_Row">
      <div className="Setting_Text">
        <span className="Setting_Label">{label}</span>
        <span className="Setting_Hint">{hint}</span>
      </div>
      <div className="Setting_Control">{control}</div>
    </div>
  );

  return (
    <div className="Page_Card Workflow_Settings">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('workflows.settings.title')}</span>
          <span className="Card_Subtitle">{t('workflows.settings.subtitle')}</span>
        </div>
      </div>
      <div className="Settings_List">
        {row(
          t('workflows.settings.name'),
          t('workflows.settings.nameHint'),
          <Global_Input
            value={name}
            maxLength={120}
            disabled={readOnly}
            onChange={(event) => setName(event.target.value)}
            ariaLabel={t('workflows.settings.name')}
          />,
        )}
        {row(
          t('workflows.settings.description'),
          t('workflows.settings.descriptionHint'),
          <textarea
            className="Form_Textarea"
            rows={3}
            value={description}
            maxLength={2000}
            disabled={readOnly}
            aria-label={t('workflows.settings.description')}
            onChange={(event) => setDescription(event.target.value)}
          />,
        )}
        {options.software.length > 0 &&
          row(
            t('workflows.settings.software'),
            t('workflows.settings.softwareHint'),
            <Global_Dropdown
              value={softwareId}
              disabled={readOnly}
              onChange={(value) => setSoftwareId(String(value))}
              options={[
                { value: '', label: t('workflows.settings.none') },
                ...options.software.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />,
          )}
        {options.projects.length > 0 &&
          row(
            t('workflows.settings.project'),
            t('workflows.settings.projectHint'),
            <Global_Dropdown
              value={projectId}
              disabled={readOnly}
              onChange={(value) => setProjectId(String(value))}
              options={[
                { value: '', label: t('workflows.settings.none') },
                ...options.projects.map((item) => ({ value: item.id, label: item.name })),
              ]}
            />,
          )}
        {row(
          t('workflows.settings.maxParallel'),
          t('workflows.settings.maxParallelHint'),
          <Global_Input
            type="number"
            min={1}
            max={10}
            step={1}
            value={maxParallel}
            disabled={readOnly}
            onChange={(event) => setMaxParallel(event.target.value)}
            ariaLabel={t('workflows.settings.maxParallel')}
          />,
        )}
        {row(
          t('workflows.settings.retentionDays'),
          t('workflows.settings.retentionDaysHint'),
          <Global_Input
            type="number"
            min={1}
            max={365}
            step={1}
            value={retentionDays}
            disabled={readOnly}
            onChange={(event) => setRetentionDays(event.target.value)}
            ariaLabel={t('workflows.settings.retentionDays')}
          />,
        )}
        {row(
          t('workflows.settings.onError'),
          t('workflows.settings.onErrorHint'),
          <Global_Dropdown
            value={onError}
            disabled={readOnly}
            onChange={(value) => setOnError(value as 'stop' | 'continue')}
            options={[
              { value: 'stop', label: t('workflows.settings.onError_stop') },
              { value: 'continue', label: t('workflows.settings.onError_continue') },
            ]}
          />,
        )}
      </div>
      {!readOnly && (
        <div className="Card_Footer End">
          <Simple_Button
            text={t('workflows.settings.save')}
            auto
            disabled={!valid || saving}
            onClick={() => void save()}
          />
        </div>
      )}
    </div>
  );
};

export default Workflow_Settings;

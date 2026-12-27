import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import http from '../../../../Service/httpService';
import { End_Points } from '../../../../Service/endPoints';
import type { New_Project } from '../../../../Hooks/Projects/useProjects';
import Color_Picker from './Color_Picker';

interface Project_Form_Popover_Props {
  companyId: string;
  onClose: () => void;
  onCreate: (input: New_Project) => Promise<unknown>;
}

/** Um projeto novo: o nome, o prefixo das tarefas (sem ele, as iniciais), a cor e o software. */
const Project_Form_Popover = ({ companyId, onClose, onCreate }: Project_Form_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(0);
  const [softwareId, setSoftwareId] = useState('');
  const [software, setSoftware] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);

  // O software da empresa (o módulo pode estar desligado: então não há lista)
  useEffect(() => {
    http
      .get<{ id: string; name: string }[]>(End_Points.Company_Software_Endpoint(companyId))
      .then((response) => setSoftware(Array.isArray(response.data) ? response.data : []))
      .catch(() => setSoftware([]));
  }, [companyId]);

  const submit = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      await onCreate({
        name: name.trim(),
        identifier: identifier.trim() || undefined,
        description: description.trim() || undefined,
        color,
        softwareId: softwareId || undefined,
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
          <span className="Popover_Title">{t('projects.form.title')}</span>
          <span className="Popover_Subtitle">{t('projects.form.subtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Form_Field">
          <label htmlFor="project-name">{t('projects.form.name')}</label>
          <Global_Input
            id="project-name"
            value={name}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <label htmlFor="project-identifier">{t('projects.form.identifier')}</label>
          <Global_Input
            id="project-identifier"
            value={identifier}
            maxLength={6}
            placeholder="APP"
            onChange={(event) => setIdentifier(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          />
          <span className="Field_Hint">{t('projects.form.identifierHint')}</span>
        </div>
        <div className="Form_Field">
          <label htmlFor="project-description">{t('projects.form.description')}</label>
          <textarea
            id="project-description"
            className="Form_Textarea"
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="Form_Field">
          <span className="Form_Label">{t('projects.form.color')}</span>
          <Color_Picker value={color} onChange={setColor} kind="project" />
        </div>
        {software.length > 0 && (
          <div className="Form_Field">
            <label htmlFor="project-software">{t('projects.form.software')}</label>
            <Global_Dropdown
              id="project-software"
              value={softwareId}
              onChange={(value) => setSoftwareId(String(value))}
              options={[
                { value: '', label: t('projects.form.noSoftware') },
                ...software.map((item) => ({ value: item.id, label: item.name })),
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
          <Simple_Button text={t('projects.form.create')} type="submit" disabled={!name.trim() || saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Project_Form_Popover;

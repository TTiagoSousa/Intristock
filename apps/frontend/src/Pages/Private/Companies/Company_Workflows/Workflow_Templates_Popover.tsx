import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import type { Workflow_Template } from '../../../../Hooks/Workflows/useWorkflows';
import type { Node_Type } from '../../../../Hooks/Workflows/workflowTypes';
import Node_Icon from './Node_Icon';

interface Workflow_Templates_Popover_Props {
  types: Node_Type[];
  load: () => Promise<Workflow_Template[]>;
  onClose: () => void;
  onCreate: (key: string, input: { name: string; description?: string }) => Promise<unknown>;
}

/**
 * Os modelos, como no MyHomeLab: workflows prontos a criar (os ícones dos passos, o
 * nome e o que fazem). Criam-se desligados e abrem no editor para acabar de configurar.
 */
const Workflow_Templates_Popover = ({ types, load, onClose, onCreate }: Workflow_Templates_Popover_Props) => {
  const { t } = useTranslation();
  const { setAlert } = useAlert();
  const [templates, setTemplates] = useState<Workflow_Template[] | null>(null);
  const [creating, setCreating] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    load()
      .then((result) => alive && setTemplates(result))
      .catch((reason: unknown) => {
        if (!alive) return;
        setTemplates([]);
        setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
      });
    return () => {
      alive = false;
    };
    // só ao abrir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const create = async (key: string) => {
    if (creating) return;
    setCreating(key);
    try {
      await onCreate(key, {
        name: t(`workflows.templates.${key}.name`),
        description: t(`workflows.templates.${key}.description`),
      });
    } catch (reason) {
      setAlert({ open: true, type: 'error', message: getErrorMessage(reason) });
      setCreating(null);
    }
  };

  return (
    <Popover_Shell onClose={onClose} className="Narrow">
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('workflows.templates.title')}</span>
          <span className="Popover_Subtitle">{t('workflows.templates.subtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        {templates === null ? (
          <p className="Muted">{t('common.loading')}</p>
        ) : (
          <ul className="Workflow_Templates">
            {templates.map((template) => (
              <li key={template.key} className="Workflow_Template_Row">
                <span className="Workflow_Template_Icons">
                  {[...new Set(template.nodeTypes)].map((type) => (
                    <Node_Icon key={type} type={type} definition={types.find((item) => item.type === type)} />
                  ))}
                </span>
                <span className="Workflow_Template_Text">
                  <span className="Workflow_Template_Name">{t(`workflows.templates.${template.key}.name`)}</span>
                  <span className="Workflow_Template_Description">
                    {t(`workflows.templates.${template.key}.description`)}
                  </span>
                </span>
                <Simple_Button
                  text={creating === template.key ? t('workflows.templates.creating') : t('workflows.templates.create')}
                  variant="Ghost"
                  small
                  auto
                  disabled={Boolean(creating)}
                  onClick={() => void create(template.key)}
                />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Popover_Shell>
  );
};

export default Workflow_Templates_Popover;

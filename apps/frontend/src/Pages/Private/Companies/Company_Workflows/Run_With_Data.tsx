import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import * as Icon from '../../../../Imports/icons';
import { pairsToData, parseRunData } from './runData';

interface Run_With_Data_Props {
  // Correr ou simular (muda o título e o botão)
  mode: 'run' | 'simulate';
  busy: boolean;
  onSubmit: (data: Record<string, unknown>) => void | Promise<unknown>;
  onClose: () => void;
}

/**
 * Os dados com que se corre (ou simula) o workflow: em JSON (um objeto) ou campo a
 * campo. O gatilho manual entrega-os aos passos, que os leem nas fichas `{{campo}}`.
 */
const Run_With_Data = ({ mode, busy, onSubmit, onClose }: Run_With_Data_Props) => {
  const { t } = useTranslation();
  const [kind, setKind] = useState<'json' | 'pairs'>('json');
  const [text, setText] = useState('{\n  \n}');
  const [pairs, setPairs] = useState([{ key: '', value: '' }]);
  const data = kind === 'json' ? parseRunData(text) : pairsToData(pairs);

  return (
    <Popover_Shell
      onClose={onClose}
      className="Narrow"
      as="form"
      onSubmit={(event) => {
        event.preventDefault();
        if (data && !busy) void onSubmit(data);
      }}
    >
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">
            {t(mode === 'run' ? 'workflows.runData.title' : 'workflows.runData.simulateTitle')}
          </span>
          <span className="Popover_Subtitle">{t('workflows.runData.subtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body Single_Column">
        <div className="Tabs Workflow_Segmented" role="group">
          {(['json', 'pairs'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={kind === item ? 'Active' : ''}
              aria-pressed={kind === item}
              onClick={() => setKind(item)}
            >
              {t(`workflows.runData.${item}`)}
            </button>
          ))}
        </div>

        {kind === 'json' ? (
          <div className="Form_Field">
            <label htmlFor="workflow-run-data">{t('workflows.runData.json')}</label>
            <textarea
              id="workflow-run-data"
              className="Form_Textarea Workflow_Template"
              rows={8}
              value={text}
              spellCheck={false}
              onChange={(event) => setText(event.target.value)}
            />
          </div>
        ) : (
          <div className="Workflow_List">
            {pairs.map((pair, index) => (
              <div key={index} className="Workflow_Pair">
                <Global_Input
                  value={pair.key}
                  placeholder={t('workflows.params.key')}
                  ariaLabel={t('workflows.params.key')}
                  onChange={(event) =>
                    setPairs(pairs.map((item, at) => (at === index ? { ...item, key: event.target.value } : item)))
                  }
                />
                <Global_Input
                  value={pair.value}
                  placeholder={t('workflows.params.value')}
                  ariaLabel={t('workflows.params.value')}
                  onChange={(event) =>
                    setPairs(pairs.map((item, at) => (at === index ? { ...item, value: event.target.value } : item)))
                  }
                />
                <button
                  type="button"
                  className="Icon_Button Tiny Workflow_Row_Remove"
                  aria-label={t('workflows.params.remove')}
                  onClick={() => setPairs(pairs.filter((_, at) => at !== index))}
                >
                  <Icon.Close />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="Workflow_Add_Row"
              onClick={() => setPairs([...pairs, { key: '', value: '' }])}
            >
              <Icon.Plus />
              {t('workflows.params.addField')}
            </button>
          </div>
        )}
        <span className={data ? 'Workflow_Field_Hint' : 'Workflow_Field_Error'}>
          {data ? t('workflows.runData.hint', { example: '{{campo}}' }) : t('workflows.runData.invalid')}
        </span>
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button
            text={t(mode === 'run' ? 'workflows.page.runNow' : 'workflows.simulate.run')}
            type="submit"
            disabled={!data || busy}
          />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Run_With_Data;

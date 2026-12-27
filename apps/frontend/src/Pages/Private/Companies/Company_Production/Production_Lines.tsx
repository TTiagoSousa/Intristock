import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import * as Icon from '../../../../Imports/icons';

export interface Production_Line {
  // O item (matérias-primas) ou o ativo (máquinas)
  id: string;
  // A quantidade ou as horas, como se escreveu
  amount: string;
}

interface Production_Lines_Props {
  kind: 'inputs' | 'machines';
  editable: boolean;
  lines: Production_Line[];
  options: { value: string; label: string }[];
  // Não há nada para escolher (nenhuma máquina com horas)
  emptyOptions?: boolean;
  onChange: (lines: Production_Line[]) => void;
}

// As linhas de uma produção: as matérias-primas (item + quantidade) ou as máquinas
// (ativo + horas). Cada uma escolhe-se uma vez: as já escolhidas saem das outras.
const Production_Lines = ({ kind, editable, lines, options, emptyOptions, onChange }: Production_Lines_Props) => {
  const { t } = useTranslation();
  const isInputs = kind === 'inputs';

  const change = (index: number, patch: Partial<Production_Line>) =>
    onChange(lines.map((line, at) => (at === index ? { ...line, ...patch } : line)));

  return (
    <div className="Production_Lines">
      <span className="Field_Hint">{t(isInputs ? 'production.inputsHint' : 'production.machinesHint')}</span>
      {emptyOptions && <span className="Field_Hint Field_Hint_Error">{t('production.noMachineAssets')}</span>}

      {lines.length === 0 ? (
        <span className="Empty_Message">{t(isInputs ? 'production.noInputs' : 'production.noMachines')}</span>
      ) : (
        <div className="Production_Lines_Rows">
          {lines.map((line, index) => (
            <div className="Production_Line" key={index}>
              <div className="Form_Field">
                <label htmlFor={`production-${kind}-${index}`}>
                  {t(isInputs ? 'production.inputItem' : 'production.machine')}
                </label>
                <Global_Dropdown
                  id={`production-${kind}-${index}`}
                  value={line.id}
                  onChange={(value) => change(index, { id: String(value) })}
                  placeholder={t(isInputs ? 'production.selectItem' : 'production.selectMachine')}
                  options={options.filter(
                    (option) => option.value === line.id || !lines.some((other) => other.id === option.value),
                  )}
                  disabled={!editable}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor={`production-${kind}-${index}-amount`}>
                  {t(isInputs ? 'production.inputQuantity' : 'production.machineHours')}
                </label>
                <Global_Input
                  id={`production-${kind}-${index}-amount`}
                  type="number"
                  value={line.amount}
                  onChange={(event) => change(index, { amount: event.target.value })}
                  placeholder="0"
                  disabled={!editable}
                />
              </div>
              {editable && (
                <button
                  type="button"
                  className="Row_Action Danger Production_Line_Remove"
                  onClick={() => onChange(lines.filter((_, at) => at !== index))}
                  aria-label={t('production.remove')}
                >
                  <Icon.Trash />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {editable && (
        <div>
          <Simple_Button
            text={t(isInputs ? 'production.addInput' : 'production.addMachine')}
            variant="Ghost"
            small
            auto
            onClick={() => onChange([...lines, { id: '', amount: '' }])}
          />
        </div>
      )}
    </div>
  );
};

export default Production_Lines;

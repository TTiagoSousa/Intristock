import { useTranslation } from 'react-i18next';
import { PROJECT_COLORS, STATE_COLORS } from '../../../../Hooks/Projects/projectTypes';

interface Color_Picker_Props {
  value: number;
  onChange: (value: number) => void;
  // project = os tokens `project-color-N`; state = os `project-state-N`
  kind: 'project' | 'state';
}

/** As cores dos projetos, das colunas e das etiquetas: um botão por token. */
const Color_Picker = ({ value, onChange, kind }: Color_Picker_Props) => {
  const { t } = useTranslation();
  const count = kind === 'project' ? PROJECT_COLORS : STATE_COLORS;
  return (
    <div className="Project_Color_Picker" role="radiogroup" aria-label={t('projects.form.color')}>
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          role="radio"
          aria-checked={value === index}
          aria-label={t('projects.form.colorN', { n: index + 1 })}
          className={`Project_Color_Swatch ${kind === 'project' ? 'Color' : 'State'}_${index}${value === index ? ' Selected' : ''}`}
          onClick={() => onChange(index)}
        />
      ))}
    </div>
  );
};

export default Color_Picker;

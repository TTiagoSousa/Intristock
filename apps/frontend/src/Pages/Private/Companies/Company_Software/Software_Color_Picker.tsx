import { useTranslation } from 'react-i18next';
import { SOFTWARE_COLOR_COUNT } from '../../../../Hooks/Companies/useSoftware';

interface Software_Color_Picker_Props {
  value: number;
  onChange: (color: number) => void;
  // `mark` são as cores dos softwares, `tone` as das etiquetas
  palette?: 'mark' | 'tone';
  ariaLabel: string;
}

/** As cores para escolher, uma bola cada (um grupo de rádios). */
const Software_Color_Picker = ({ value, onChange, palette = 'mark', ariaLabel }: Software_Color_Picker_Props) => {
  const { t } = useTranslation();
  const prefix = palette === 'mark' ? 'Software_Mark_' : 'Software_Tone_';
  return (
    <div className="Software_Colors" role="radiogroup" aria-label={ariaLabel}>
      {Array.from({ length: SOFTWARE_COLOR_COUNT }, (_, color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={value === color}
          aria-label={t('software.colorN', { n: color + 1 })}
          className={`Software_Color ${prefix}${color}${value === color ? ' Active' : ''}`}
          onClick={() => onChange(color)}
        />
      ))}
    </div>
  );
};

export default Software_Color_Picker;

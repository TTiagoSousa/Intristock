import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDismiss } from './useDismiss';

// O que se escolhe nas definições do mapa (fica no browser com o resto da página)
export interface World_Map_Display_Settings {
  dayNight: boolean;
  arcs: boolean;
  pulse: boolean;
}

interface World_Map_Settings_Props {
  settings: World_Map_Display_Settings;
  onChange: (patch: Partial<World_Map_Display_Settings>) => void;
}

const OPTIONS: (keyof World_Map_Display_Settings)[] = ['dayNight', 'arcs', 'pulse'];

/** O botão das definições, ao lado das Camadas: como o mapa se desenha (dia e noite, arcos, pulso dos recentes). */
const World_Map_Settings = ({ settings, onChange }: World_Map_Settings_Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, rootRef, close);

  return (
    <div className="World_Map_Layers" ref={rootRef}>
      {open && (
        <div
          className="World_Map_Layers_Menu World_Map_Settings_Menu"
          role="dialog"
          aria-label={t('worldMap.settings')}
        >
          <div className="World_Map_Layers_Head">
            <span className="World_Map_Layers_Title">{t('worldMap.settings')}</span>
          </div>
          <div className="World_Map_Layers_Body">
            {OPTIONS.map((option) => (
              <label key={option} className="World_Map_Check World_Map_Check_Option">
                <input
                  type="checkbox"
                  checked={settings[option]}
                  onChange={() => onChange({ [option]: !settings[option] })}
                />
                <span className="World_Map_Check_Label">
                  {t(`worldMap.option_${option}`)}
                  <span className="World_Map_Check_Hint">{t(`worldMap.option_${option}_hint`)}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        className={`World_Map_Toggle ${open ? 'Active' : ''}`}
        aria-expanded={open}
        aria-label={t('worldMap.settings')}
        title={t('worldMap.settings')}
        onClick={() => setOpen((current) => !current)}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path
            d="M2 4.5h7M12 4.5h2M2 11.5h2M7 11.5h7M10.5 3v3M5.5 10v3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
};

export default World_Map_Settings;

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  SOFTWARE_COLOR_COUNT,
  notifySoftwareChanged,
  softwareApi,
  useSoftwareLabels,
} from '../../../../Hooks/Companies/useSoftware';
import Software_Color_Picker from './Software_Color_Picker';
import Software_Label_Chip from './Software_Label_Chip';
import './Software_Form.scss';

interface Software_Labels_Popover_Props {
  companyId: string;
  // Sem ela, só se veem (quem não edita software)
  canEdit: boolean;
  onClose: () => void;
}

/**
 * As etiquetas do software da empresa: o nome, a cor e quantos softwares têm cada uma; mudar o
 * nome (ao sair do campo), a cor, apagar (pergunta na própria linha) e criar uma nova. Cada
 * mudança grava logo.
 */
const Software_Labels_Popover = ({ companyId, canEdit, onClose }: Software_Labels_Popover_Props) => {
  const { t } = useTranslation();
  const { data, error: loadError, reload } = useSoftwareLabels(companyId);
  const [names, setNames] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      notifySoftwareChanged();
      reload();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };

  const rename = (id: string, current: string) => {
    const name = names[id]?.trim();
    setNames((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    if (!name || name === current) return;
    void run(() => softwareApi.updateLabel(companyId, id, { name }));
  };

  const create = () => {
    const name = draft.trim();
    if (!name || busy) return;
    void run(async () => {
      await softwareApi.createLabel(companyId, { name, color: (data?.length ?? 0) % SOFTWARE_COLOR_COUNT });
      setDraft('');
    });
  };

  return (
    <Popover_Shell onClose={onClose}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{t('software.labelsTitle')}</span>
          <span className="Popover_Subtitle">{t('software.labelsSubtitle')}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>

      <div className="Popover_Body">
        {loadError && <span className="Field_Hint Software_Error">{loadError}</span>}
        {!data ? (
          !loadError && <span className="Field_Hint">{t('common.loading')}</span>
        ) : data.length === 0 ? (
          <span className="Field_Hint">{t('software.labelsEmpty')}</span>
        ) : (
          <ul className="Software_Label_Rows">
            {data.map((label) => (
              <li key={label.id} className="Software_Label_Row">
                {canEdit ? (
                  <>
                    <Software_Color_Picker
                      value={label.color}
                      palette="tone"
                      ariaLabel={t('software.labelColor', { name: label.name })}
                      onChange={(color) =>
                        color !== label.color && void run(() => softwareApi.updateLabel(companyId, label.id, { color }))
                      }
                    />
                    <div
                      className="Software_Label_Name"
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          rename(label.id, label.name);
                        }
                      }}
                    >
                      <Global_Input
                        value={names[label.id] ?? label.name}
                        maxLength={40}
                        ariaLabel={t('software.labelName')}
                        onChange={(event) => setNames((previous) => ({ ...previous, [label.id]: event.target.value }))}
                        onBlur={() => rename(label.id, label.name)}
                      />
                    </div>
                  </>
                ) : (
                  <Software_Label_Chip label={label} />
                )}
                <span className="Software_Sub Software_Label_Count">
                  {t('software.labelCount', { count: label._count.software })}
                </span>
                {canEdit &&
                  (confirming === label.id ? (
                    <span className="Software_Label_Confirm">
                      <span className="Software_Sub">{t('software.labelDeleteConfirm')}</span>
                      <Simple_Button
                        text={t('software.labelDelete')}
                        variant="Danger"
                        small
                        auto
                        disabled={busy}
                        onClick={() => {
                          setConfirming(null);
                          void run(() => softwareApi.deleteLabel(companyId, label.id));
                        }}
                      />
                      <Simple_Button
                        text={t('common.cancel')}
                        variant="Ghost"
                        small
                        auto
                        onClick={() => setConfirming(null)}
                      />
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="Software_Icon_Button Danger"
                      aria-label={t('software.labelDelete')}
                      onClick={() => setConfirming(label.id)}
                    >
                      ×
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}

        {canEdit && (
          <div
            className="Software_Inline_Add"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                create();
              }
            }}
          >
            <Global_Input
              value={draft}
              maxLength={40}
              ariaLabel={t('software.labelNew')}
              placeholder={t('software.labelNewPlaceholder')}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Simple_Button
              text={t('software.labelAdd')}
              variant="Ghost"
              small
              auto
              disabled={!draft.trim() || busy}
              onClick={create}
            />
          </div>
        )}
        {error && <span className="Field_Hint Software_Error">{error}</span>}
      </div>
    </Popover_Shell>
  );
};

export default Software_Labels_Popover;

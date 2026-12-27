import { useTranslation } from 'react-i18next';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import {
  SOFTWARE_COMPONENT_KINDS,
  SOFTWARE_STATUSES,
  type Software_Component_Kind,
  type Software_Status,
} from '../../../../Hooks/Companies/useSoftware';
import { emptyPart, type Part_Draft } from './softwareParts';

const MAX_PARTS = 50;

interface Software_Parts_Editor_Props {
  parts: Part_Draft[];
  onChange: (parts: Part_Draft[]) => void;
}

/** As partes de um software no formulário: juntar, corrigir, subir/descer e tirar (grava-se tudo no fim). */
const Software_Parts_Editor = ({ parts, onChange }: Software_Parts_Editor_Props) => {
  const { t } = useTranslation();

  const patch = (key: string, changes: Partial<Part_Draft>) =>
    onChange(parts.map((part) => (part.key === key ? { ...part, ...changes } : part)));
  const move = (index: number, by: number) => {
    const next = [...parts];
    const [part] = next.splice(index, 1);
    next.splice(index + by, 0, part);
    onChange(next);
  };

  return (
    <div className="Software_Parts">
      <span className="Field_Hint">{t('software.partsHint')}</span>
      {parts.length === 0 && <span className="Software_Message Software_Parts_Empty">{t('software.partsEmpty')}</span>}
      {parts.map((part, index) => {
        const field = (name: string) => `software-part-${part.key}-${name}`;
        return (
          <div key={part.key} className="Software_Part_Card">
            <div className="Software_Part_Head">
              <span className="Software_Part_Number">{index + 1}</span>
              <span className="Software_Strong Software_Part_Title">
                {part.name.trim() || t('software.partUntitled')}
              </span>
              <div className="Software_Part_Actions">
                <button
                  type="button"
                  className="Software_Icon_Button"
                  aria-label={t('software.partUp')}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="Software_Icon_Button"
                  aria-label={t('software.partDown')}
                  disabled={index === parts.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="Software_Icon_Button Danger"
                  aria-label={t('software.partRemove')}
                  onClick={() => onChange(parts.filter((item) => item.key !== part.key))}
                >
                  ×
                </button>
              </div>
            </div>
            <div className="Software_Form_Grid">
              <div className="Form_Field">
                <label htmlFor={field('name')}>{t('software.partName')} *</label>
                <Global_Input
                  id={field('name')}
                  value={part.name}
                  maxLength={120}
                  placeholder={t('software.partNamePlaceholder')}
                  onChange={(event) => patch(part.key, { name: event.target.value })}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor={field('kind')}>{t('software.partKind')}</label>
                <Global_Dropdown
                  id={field('kind')}
                  value={part.kind}
                  onChange={(value) => patch(part.key, { kind: value as Software_Component_Kind })}
                  options={SOFTWARE_COMPONENT_KINDS.map((value) => ({ value, label: t(`software.part_${value}`) }))}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor={field('status')}>{t('software.status')}</label>
                <Global_Dropdown
                  id={field('status')}
                  value={part.status}
                  onChange={(value) => patch(part.key, { status: value as Software_Status })}
                  options={SOFTWARE_STATUSES.map((value) => ({ value, label: t(`software.status_${value}`) }))}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor={field('version')}>{t('software.currentVersion')}</label>
                <Global_Input
                  id={field('version')}
                  value={part.version}
                  maxLength={40}
                  placeholder="1.0.0"
                  onChange={(event) => patch(part.key, { version: event.target.value })}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor={field('url')}>{t('software.partUrl')}</label>
                <Global_Input
                  id={field('url')}
                  type="url"
                  value={part.url}
                  maxLength={300}
                  placeholder="https://"
                  onChange={(event) => patch(part.key, { url: event.target.value })}
                />
              </div>
              <div className="Form_Field">
                <label htmlFor={field('store')}>{t('software.partStoreUrl')}</label>
                <Global_Input
                  id={field('store')}
                  type="url"
                  value={part.storeUrl}
                  maxLength={300}
                  placeholder="https://play.google.com/…"
                  onChange={(event) => patch(part.key, { storeUrl: event.target.value })}
                />
              </div>
              <div className="Form_Field Full_Width">
                <label htmlFor={field('notes')}>{t('software.partNotes')}</label>
                <textarea
                  id={field('notes')}
                  className="Form_Textarea"
                  value={part.notes}
                  maxLength={2000}
                  rows={2}
                  onChange={(event) => patch(part.key, { notes: event.target.value })}
                />
              </div>
            </div>
          </div>
        );
      })}
      <div className="Software_Parts_Add">
        <Simple_Button
          text={t('software.partAdd')}
          variant="Ghost"
          small
          auto
          disabled={parts.length >= MAX_PARTS}
          onClick={() => onChange([...parts, emptyPart()])}
        />
      </div>
    </div>
  );
};

export default Software_Parts_Editor;

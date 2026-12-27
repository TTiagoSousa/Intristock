import { useTranslation } from 'react-i18next';
import type { Node_Type } from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import { typeKey } from './workflowFormat';

interface Node_Palette_Props {
  types: Node_Type[];
  onAdd: (type: Node_Type) => void;
}

const GROUPS: Node_Type['category'][] = ['logic', 'project'];
const APP_ICONS = { core: Icon.Workflow, github: Icon.Code, projects: Icon.Board };

/** Os passos que se juntam ao desenho, por grupo (o gatilho muda-se no painel dele). */
const Node_Palette = ({ types, onAdd }: Node_Palette_Props) => {
  const { t } = useTranslation();

  return (
    <aside className="Card Workflow_Palette" aria-label={t('workflows.editor.palette')}>
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('workflows.editor.palette')}</span>
          <span className="Card_Subtitle">{t('workflows.editor.paletteHint')}</span>
        </div>
      </div>
      <div className="Workflow_Palette_Body">
        {GROUPS.map((group) => {
          const list = types.filter((type) => type.category === group);
          if (!list.length) return null;
          return (
            <div key={group} className="Workflow_Palette_Group">
              <span className="Workflow_Palette_Heading">{t(`workflows.categories.${group}`)}</span>
              {list.map((type) => {
                const App_Icon = APP_ICONS[type.app];
                return (
                  <button
                    key={type.type}
                    type="button"
                    className={`Workflow_Palette_Item Category_${type.category}`}
                    onClick={() => onAdd(type)}
                  >
                    <span className="Workflow_Node_Icon" aria-hidden="true">
                      <App_Icon />
                    </span>
                    <span className="Workflow_Palette_Text">
                      <span className="Workflow_Palette_Name">{t(`workflows.nodes.${typeKey(type.type)}.label`)}</span>
                      <span className="Workflow_Palette_Hint">{t(`workflows.nodes.${typeKey(type.type)}.hint`)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </aside>
  );
};

export default Node_Palette;

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NODE_CATEGORIES, type Node_Type } from '../../../../Hooks/Workflows/workflowTypes';
import * as Icon from '../../../../Imports/icons';
import Node_Icon from './Node_Icon';
import { typeKey } from './workflowFormat';

interface Node_Picker_Props {
  types: Node_Type[];
  // O desenho já tem um gatilho: os gatilhos não aparecem (troca-se no painel dele)
  hasTrigger: boolean;
  onPick: (type: Node_Type) => void;
  onClose: () => void;
}

// Sem acentos nem maiúsculas (procurar «ação» acha «acao»)
const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * O painel «Acrescentar passo» à direita do quadro: a pesquisa e os passos por grupo
 * (Gatilhos — só sem gatilho —, Fluxo, Empresa, Projetos, GitHub e IA rápida), cada um
 * com o ícone, o nome e o que faz. Escolher um junta-o ao lado do passo escolhido (ou
 * do último) e liga-o.
 */
const Node_Picker = ({ types, hasTrigger, onPick, onClose }: Node_Picker_Props) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const words = plain(query.trim()).split(/\s+/).filter(Boolean);

  const title = (type: Node_Type) => t(`workflows.nodes.${typeKey(type.type)}.title`, { defaultValue: type.type });
  const description = (type: Node_Type) => t(`workflows.nodes.${typeKey(type.type)}.description`, { defaultValue: '' });
  const matches = (type: Node_Type) => {
    if (!words.length) return true;
    const haystack = plain(
      `${title(type)} ${description(type)} ${type.type} ${t(`workflows.categories.${type.category}`)} ${type.app}`,
    );
    return words.every((word) => haystack.includes(word));
  };

  const groups = NODE_CATEGORIES.filter((category) => category !== 'trigger' || !hasTrigger)
    .map((category) => ({
      category,
      entries: types.filter((type) => type.category === category && matches(type)),
    }))
    .filter((group) => group.entries.length > 0);

  return (
    <aside className="Workflow_Drawer" role="dialog" aria-label={t('workflows.picker.title')}>
      <header className="Workflow_Drawer_Head">
        <span className="Workflow_Drawer_Title">{t('workflows.picker.title')}</span>
        <button type="button" className="Icon_Button Tiny" onClick={onClose} aria-label={t('common.close')}>
          <Icon.Close />
        </button>
      </header>
      <div className="Node_Picker_Search">
        <div className="Global_Input With_Icon">
          <input
            type="search"
            value={query}
            autoFocus
            placeholder={t('workflows.picker.search')}
            aria-label={t('workflows.picker.search')}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && query) {
                event.stopPropagation();
                setQuery('');
              } else if (event.key === 'Enter' && groups[0]?.entries[0]) {
                onPick(groups[0].entries[0]);
              }
            }}
          />
          <span className="Input_Icon" aria-hidden="true">
            <Icon.Search />
          </span>
        </div>
      </div>
      <div className="Workflow_Drawer_Body Node_Picker_Body">
        {groups.length === 0 && <p className="Muted Node_Picker_Empty">{t('workflows.picker.empty')}</p>}
        {groups.map((group) => (
          <section key={group.category} className="Node_Picker_Group">
            <span className="Node_Picker_Heading">{t(`workflows.categories.${group.category}`)}</span>
            <ul className="Node_Picker_List">
              {group.entries.map((type) => (
                <li key={type.type}>
                  <button type="button" className="Node_Picker_Item" onClick={() => onPick(type)}>
                    <Node_Icon type={type.type} definition={type} />
                    <span className="Node_Picker_Text">
                      <b>{title(type)}</b>
                      {description(type) && <small>{description(type)}</small>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </aside>
  );
};

export default Node_Picker;

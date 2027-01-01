import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Node_App, Node_Type } from '../../../../Hooks/Workflows/workflowTypes';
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

// As apps (integrações), pela ordem do painel; o `core` é o fluxo e os gatilhos gerais
const WORKFLOW_APPS: Exclude<Node_App, 'core'>[] = ['company', 'projects', 'gmail', 'drive', 'tasks', 'ai'];

// Sem acentos nem maiúsculas (procurar «ação» acha «acao»)
const plain = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * O painel «Acrescentar passo», como no MyHomeLab (e no n8n): à entrada as apps — cada
 * uma abre as ações e os gatilhos dela —, os gatilhos gerais (só sem gatilho) e o fluxo;
 * a pesquisa procura em tudo. Escolher um junta-o ao lado do passo escolhido e liga-o.
 */
const Node_Picker = ({ types, hasTrigger, onPick, onClose }: Node_Picker_Props) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [app, setApp] = useState<Node_App | null>(null);
  const words = plain(query.trim()).split(/\s+/).filter(Boolean);

  const usable = types.filter((type) => type.category !== 'trigger' || !hasTrigger);
  const title = (type: Node_Type) => t(`workflows.nodes.${typeKey(type.type)}.title`, { defaultValue: type.type });
  const description = (type: Node_Type) => t(`workflows.nodes.${typeKey(type.type)}.description`, { defaultValue: '' });
  const appName = (key: Node_App) => t(`workflows.apps.${key}.name`);
  const matches = (type: Node_Type) => {
    const haystack = plain(
      `${title(type)} ${description(type)} ${type.type} ${appName(type.app)} ${t(`workflows.apps.${type.app}.keywords`, { defaultValue: '' })}`,
    );
    return words.every((word) => haystack.includes(word));
  };

  const apps = WORKFLOW_APPS.map((key) => ({ key, entries: usable.filter((type) => type.app === key) })).filter(
    (item) => item.entries.length > 0,
  );
  const coreTriggers = usable.filter((type) => type.app === 'core' && type.category === 'trigger');
  const flow = usable.filter((type) => type.app === 'core' && type.category !== 'trigger');
  const found = words.length ? usable.filter(matches) : [];
  const inApp = app ? usable.filter((type) => type.app === app) : [];

  const renderEntry = (type: Node_Type) => (
    <li key={type.type}>
      <button type="button" className="Node_Picker_Item" onClick={() => onPick(type)}>
        <Node_Icon type={type.type} definition={type} />
        <span className="Node_Picker_Text">
          <b>{title(type)}</b>
          {description(type) && <small>{description(type)}</small>}
        </span>
        {type.sideEffects && (
          <span className="Node_Picker_Writes" title={t('workflows.editor.writes')}>
            <Icon.Edit />
          </span>
        )}
      </button>
    </li>
  );

  const section = (key: string, label: string, entries: Node_Type[]) =>
    entries.length > 0 && (
      <section key={key} className="Node_Picker_Group">
        <span className="Node_Picker_Heading">{label}</span>
        <ul className="Node_Picker_List">{entries.map(renderEntry)}</ul>
      </section>
    );

  return (
    <aside className="Workflow_Drawer" role="dialog" aria-label={t('workflows.picker.title')}>
      <header className="Workflow_Drawer_Head">
        {app && !words.length ? (
          <button type="button" className="Node_Picker_Back" onClick={() => setApp(null)}>
            <Icon.Chevron_Left />
            <span>{appName(app)}</span>
          </button>
        ) : (
          <span className="Workflow_Drawer_Title">{t('workflows.picker.title')}</span>
        )}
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
              if (event.key === 'Escape' && (query || app)) {
                event.stopPropagation();
                if (query) setQuery('');
                else setApp(null);
              } else if (event.key === 'Enter' && found[0]) {
                onPick(found[0]);
              }
            }}
          />
          <span className="Input_Icon" aria-hidden="true">
            <Icon.Search />
          </span>
        </div>
      </div>
      <div className="Workflow_Drawer_Body Node_Picker_Body">
        {words.length ? (
          found.length ? (
            <ul className="Node_Picker_List">{found.map(renderEntry)}</ul>
          ) : (
            <p className="Muted Node_Picker_Empty">{t('workflows.picker.empty')}</p>
          )
        ) : app ? (
          <>
            {section(
              'triggers',
              t('workflows.picker.triggers'),
              inApp.filter((type) => type.category === 'trigger'),
            )}
            {section(
              'actions',
              t('workflows.picker.actions'),
              inApp.filter((type) => type.category !== 'trigger'),
            )}
          </>
        ) : (
          <>
            <section className="Node_Picker_Group">
              <span className="Node_Picker_Heading">{t('workflows.picker.apps')}</span>
              <ul className="Node_Picker_List">
                {apps.map((item) => (
                  <li key={item.key}>
                    <button type="button" className="Node_Picker_Item" onClick={() => setApp(item.key)}>
                      <Node_Icon type={item.key} definition={{ ...item.entries[0], category: item.key }} />
                      <span className="Node_Picker_Text">
                        <b>{appName(item.key)}</b>
                        <small>{t('workflows.picker.appCount', { count: item.entries.length })}</small>
                      </span>
                      <span className="Node_Picker_More" aria-hidden="true">
                        <Icon.Chevron_Right />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            {section('core-triggers', t('workflows.picker.triggers'), coreTriggers)}
            {section('flow', t('workflows.categories.flow'), flow)}
          </>
        )}
      </div>
    </aside>
  );
};

export default Node_Picker;

import { useCallback, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import { useDismiss } from './useDismiss';
import { MAX_TAB_NAME, MAX_TABS, type World_Map_Tab } from './worldMapTabs';

interface World_Map_Tabs_Props {
  tabs: World_Map_Tab[];
  active: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDuplicate: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
}

const Chevron = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="M4.5 6.5 8 10l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

const Pin = ({ filled }: { filled: boolean }) => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path
      d="M6 2.5h4l-.5 4 2 2v1h-7v-1l2-2zM8 9.5V14"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * A barra por cima do mapa: os separadores fixados (cada um com as escolhas e a vista dele), o «+» para um novo e o
 * menu com todos, onde se escolhe quais ficam na barra. O separador aberto tem o menu dele (mudar o nome, duplicar,
 * tirar da barra, eliminar).
 */
const World_Map_Tabs = (props: World_Map_Tabs_Props) => {
  const { tabs, active, onSelect, onCreate, onDuplicate, onRename, onTogglePin, onDelete } = props;
  const { t } = useTranslation();
  // O menu aberto: o do separador ativo ou o da lista de todos
  const [menu, setMenu] = useState<'tab' | 'all' | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<World_Map_Tab | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setMenu(null), []);
  useDismiss(menu !== null, rootRef, close);

  const current = tabs.find((tab) => tab.id === active) ?? tabs[0];
  const nameOf = (tab: World_Map_Tab) => tab.name || t('worldMap.tabFirstName');
  // Na barra: os fixados e, se não estiver, o aberto
  const shown = tabs.filter((tab) => tab.pinned || tab.id === current.id);
  const full = tabs.length >= MAX_TABS;

  // O Esc cancela: o campo sai e o blur que vem com isso já não grava o nome escrito
  const cancelled = useRef(false);
  const startRename = (tab: World_Map_Tab) => {
    setMenu(null);
    cancelled.current = false;
    setRenaming({ id: tab.id, name: nameOf(tab) });
  };
  const finishRename = () => {
    if (!cancelled.current && renaming && renaming.name.trim())
      onRename(renaming.id, renaming.name.trim().slice(0, MAX_TAB_NAME));
    setRenaming(null);
  };
  const onRenameKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') finishRename();
    if (event.key === 'Escape') {
      event.stopPropagation();
      cancelled.current = true;
      setRenaming(null);
    }
  };

  return (
    <div className="World_Map_Header" ref={rootRef}>
      <div className="World_Map_Tabs" role="tablist" aria-label={t('worldMap.tabs')}>
        {shown.map((tab) => {
          const isActive = tab.id === current.id;
          if (renaming?.id === tab.id)
            return (
              <input
                key={tab.id}
                className="World_Map_Tab_Input"
                value={renaming.name}
                maxLength={MAX_TAB_NAME}
                aria-label={t('worldMap.tabName')}
                autoFocus
                onChange={(event) => setRenaming({ id: tab.id, name: event.target.value })}
                onBlur={finishRename}
                onKeyDown={onRenameKey}
              />
            );
          return (
            <div key={tab.id} className={`World_Map_Tab ${isActive ? 'Active' : ''}`}>
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                className="World_Map_Tab_Name"
                title={isActive ? t('worldMap.tabRenameHint') : nameOf(tab)}
                onClick={() => onSelect(tab.id)}
                onDoubleClick={() => startRename(tab)}
              >
                {nameOf(tab)}
              </button>
              {isActive && (
                <button
                  type="button"
                  className="World_Map_Tab_Caret"
                  aria-haspopup="menu"
                  aria-expanded={menu === 'tab'}
                  aria-label={t('worldMap.tabOptions', { name: nameOf(tab) })}
                  onClick={() => setMenu((open) => (open === 'tab' ? null : 'tab'))}
                >
                  <Chevron />
                </button>
              )}
              {isActive && menu === 'tab' && (
                <div className="World_Map_Tabs_Menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => startRename(tab)}>
                    {t('worldMap.tabRename')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={full}
                    onClick={() => {
                      setMenu(null);
                      onDuplicate(tab.id);
                    }}
                  >
                    {t('worldMap.tabDuplicate')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(null);
                      onTogglePin(tab.id);
                    }}
                  >
                    {tab.pinned ? t('worldMap.tabUnpin') : t('worldMap.tabPin')}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="Danger"
                    disabled={tabs.length < 2}
                    onClick={() => {
                      setMenu(null);
                      setDeleting(tab);
                    }}
                  >
                    {t('worldMap.tabDelete')}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className="World_Map_Tab_Add"
          disabled={full}
          aria-label={t('worldMap.tabNew')}
          title={full ? t('worldMap.tabLimit', { count: MAX_TABS }) : t('worldMap.tabNew')}
          onClick={onCreate}
        >
          +
        </button>
      </div>

      <div className="World_Map_Tabs_All">
        <button
          type="button"
          className={`World_Map_Tabs_All_Button ${menu === 'all' ? 'Active' : ''}`}
          aria-haspopup="menu"
          aria-expanded={menu === 'all'}
          onClick={() => setMenu((open) => (open === 'all' ? null : 'all'))}
        >
          {t('worldMap.tabsAll', { count: tabs.length })}
          <Chevron />
        </button>
        {menu === 'all' && (
          <div className="World_Map_Tabs_Menu World_Map_Tabs_List" role="menu">
            <span className="World_Map_Tabs_Hint">{t('worldMap.tabsPinHint')}</span>
            {tabs.map((tab) => (
              <div key={tab.id} className={`World_Map_Tabs_Row ${tab.id === current.id ? 'Active' : ''}`}>
                <button
                  type="button"
                  role="menuitem"
                  className="World_Map_Tabs_Row_Name"
                  onClick={() => {
                    setMenu(null);
                    onSelect(tab.id);
                  }}
                >
                  {nameOf(tab)}
                </button>
                <button
                  type="button"
                  className={`World_Map_Tabs_Pin ${tab.pinned ? 'Pinned' : ''}`}
                  aria-pressed={tab.pinned}
                  aria-label={tab.pinned ? t('worldMap.tabUnpin') : t('worldMap.tabPin')}
                  title={tab.pinned ? t('worldMap.tabUnpin') : t('worldMap.tabPin')}
                  onClick={() => onTogglePin(tab.id)}
                >
                  <Pin filled={tab.pinned} />
                </button>
              </div>
            ))}
            <button
              type="button"
              role="menuitem"
              className="World_Map_Tabs_New"
              disabled={full}
              onClick={() => {
                setMenu(null);
                onCreate();
              }}
            >
              {full ? t('worldMap.tabLimit', { count: MAX_TABS }) : t('worldMap.tabNew')}
            </button>
          </div>
        )}
      </div>

      {deleting && (
        <Confirm_Popover
          title={t('worldMap.tabDeleteTitle')}
          message={t('worldMap.tabDeleteMessage', { name: nameOf(deleting) })}
          confirmText={t('worldMap.tabDelete')}
          onClose={() => setDeleting(null)}
          onConfirm={() => {
            onDelete(deleting.id);
            setDeleting(null);
          }}
        />
      )}
    </div>
  );
};

export default World_Map_Tabs;

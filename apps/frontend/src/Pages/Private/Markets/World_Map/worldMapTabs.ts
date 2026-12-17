import { normalizeSettings, type World_Map_Page_Settings } from './worldMapSettings';

// Onde o mapa está a olhar (o centro, o zoom, a inclinação e a rotação)
export interface World_Map_View {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

// Um separador do mapa: um nome, as escolhas e a vista, guardados no browser; os fixados ficam na barra de cima
export interface World_Map_Tab {
  id: string;
  // Vazio no primeiro, enquanto não se lhe dá um: o ecrã escreve «Geral» na língua de agora
  name: string;
  pinned: boolean;
  settings: World_Map_Page_Settings;
  view: World_Map_View | null;
}

export interface World_Map_Tabs_State {
  active: string;
  tabs: World_Map_Tab[];
}

export const TABS_KEY = 'intristock-world-map-tabs';
// As escolhas de antes dos separadores: passam para o primeiro
const LEGACY_KEY = 'intristock-world-map';
export const MAX_TABS = 30;
export const MAX_TAB_NAME = 40;

export const START_VIEW: World_Map_View = { center: [15, 25], zoom: 2.1, pitch: 0, bearing: 0 };

export const newTabId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const normalizeView = (value: unknown): World_Map_View | null => {
  const view = value as Partial<World_Map_View> | null;
  if (!view || !Array.isArray(view.center) || !view.center.every(finite) || !finite(view.zoom)) return null;
  return {
    center: [view.center[0], Math.max(-85, Math.min(85, view.center[1]))],
    zoom: Math.max(0, Math.min(22, view.zoom)),
    pitch: finite(view.pitch) ? view.pitch : 0,
    bearing: finite(view.bearing) ? view.bearing : 0,
  };
};

const readJson = (key: string): unknown => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

// Um nome gravado antes de as traduções carregarem (a chave em vez do texto) conta como sem nome
const UNTRANSLATED = /^worldMap\./;

/** Os separadores guardados; da primeira vez, um sem nome com as escolhas de antes. */
export const readTabs = (): World_Map_Tabs_State => {
  const saved = readJson(TABS_KEY) as { active?: unknown; tabs?: unknown } | null;
  const tabs: World_Map_Tab[] = [];
  if (saved && Array.isArray(saved.tabs)) {
    for (const item of saved.tabs.slice(0, MAX_TABS)) {
      const tab = item as Partial<World_Map_Tab> | null;
      if (!tab || typeof tab.id !== 'string' || tabs.some((other) => other.id === tab.id)) continue;
      tabs.push({
        id: tab.id,
        name:
          typeof tab.name === 'string' && !UNTRANSLATED.test(tab.name) ? tab.name.trim().slice(0, MAX_TAB_NAME) : '',
        pinned: tab.pinned !== false,
        settings: normalizeSettings(tab.settings),
        view: normalizeView(tab.view),
      });
    }
  }
  if (!tabs.length)
    tabs.push({
      id: newTabId(),
      name: '',
      pinned: true,
      settings: normalizeSettings(readJson(LEGACY_KEY)),
      view: null,
    });
  const active = tabs.some((tab) => tab.id === saved?.active) ? (saved!.active as string) : tabs[0].id;
  return { active, tabs };
};

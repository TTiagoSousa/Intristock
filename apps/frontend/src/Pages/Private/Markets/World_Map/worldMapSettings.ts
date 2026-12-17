import { MILITARY_BASE_KINDS } from '../../../../Hooks/Markets/useMilitaryBases';
import { THREAT_LAYERS } from '../../../../Hooks/Markets/useCyberThreats';
import { WORLD_EVENT_HOURS, type World_Event_Hours } from '../../../../Hooks/Markets/useWorldEvents';
import type { World_Map_Mode } from './World_Map_Canvas';
import type { World_Map_Layer_Settings } from './World_Map_Layers';
import type { World_Map_Display_Settings } from './World_Map_Settings';

// As escolhas de um separador do mapa: a janela, a vista, o globo, as camadas e as definições
export interface World_Map_Page_Settings extends World_Map_Layer_Settings, World_Map_Display_Settings {
  hours: World_Event_Hours;
  mode: World_Map_Mode;
  globe: boolean;
}

export const MODES: World_Map_Mode[] = ['points', 'heat', 'hex'];

export const DEFAULT_SETTINGS: World_Map_Page_Settings = {
  hours: 24,
  mode: 'points',
  globe: true,
  dayNight: true,
  arcs: false,
  pulse: true,
  hiddenRoots: [],
  hiddenBaseKinds: [],
  cables: true,
  landings: true,
  sanctions: true,
  fires: true,
  threats: true,
  hiddenThreatCategories: [],
};

const flag = (value: unknown, fallback: boolean) => (typeof value === 'boolean' ? value : fallback);

/** As escolhas guardadas, validadas (o que falta ou não se lê fica no de omissão). */
export const normalizeSettings = (value: unknown): World_Map_Page_Settings => {
  const saved = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    hours: WORLD_EVENT_HOURS.includes(saved.hours as World_Event_Hours)
      ? (saved.hours as World_Event_Hours)
      : DEFAULT_SETTINGS.hours,
    mode: MODES.includes(saved.mode as World_Map_Mode) ? (saved.mode as World_Map_Mode) : DEFAULT_SETTINGS.mode,
    globe: flag(saved.globe, DEFAULT_SETTINGS.globe),
    dayNight: flag(saved.dayNight, DEFAULT_SETTINGS.dayNight),
    arcs: flag(saved.arcs, DEFAULT_SETTINGS.arcs),
    pulse: flag(saved.pulse, DEFAULT_SETTINGS.pulse),
    hiddenRoots: Array.isArray(saved.hiddenRoots)
      ? saved.hiddenRoots.filter((root): root is string => typeof root === 'string')
      : [],
    hiddenBaseKinds: Array.isArray(saved.hiddenBaseKinds)
      ? MILITARY_BASE_KINDS.filter((kind) => (saved.hiddenBaseKinds as unknown[]).includes(kind))
      : [],
    cables: flag(saved.cables, DEFAULT_SETTINGS.cables),
    landings: flag(saved.landings, DEFAULT_SETTINGS.landings),
    sanctions: flag(saved.sanctions, DEFAULT_SETTINGS.sanctions),
    fires: flag(saved.fires, DEFAULT_SETTINGS.fires),
    threats: flag(saved.threats, DEFAULT_SETTINGS.threats),
    hiddenThreatCategories: Array.isArray(saved.hiddenThreatCategories)
      ? THREAT_LAYERS.filter((layer) => (saved.hiddenThreatCategories as unknown[]).includes(layer))
      : [],
  };
};

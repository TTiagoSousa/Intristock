import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PickingInfo } from '@deck.gl/core';
import { useTheme } from '../../../../Contexts/ThemeContext';
import { useWorldEvents, WORLD_EVENT_HOURS, type World_Event } from '../../../../Hooks/Markets/useWorldEvents';
import { MILITARY_BASE_KINDS, useMilitaryBases, type Military_Base } from '../../../../Hooks/Markets/useMilitaryBases';
import {
  useSubmarineCables,
  type Cable_Landing,
  type Submarine_Cable,
} from '../../../../Hooks/Markets/useSubmarineCables';
import { useSanctions, type Country_Sanctions } from '../../../../Hooks/Markets/useSanctions';
import { useFires, type Fire } from '../../../../Hooks/Markets/useFires';
import {
  THREAT_LAYERS,
  useCyberThreats,
  type Attack_Pair,
  type Cyber_Threat,
  type Ransomware_Victim,
} from '../../../../Hooks/Markets/useCyberThreats';
import { localeOf } from '../../../../utils/locale';
import World_Map_Canvas, { type World_Map_Focus } from './World_Map_Canvas';
import World_Map_Layers from './World_Map_Layers';
import {
  Attack_Card,
  Base_Card,
  Cable_Card,
  Event_Card,
  Fire_Card,
  Landing_Card,
  Threat_Card,
  Victim_Card,
} from './World_Map_Card';
import World_Map_Panel from './World_Map_Panel';
import World_Map_Settings from './World_Map_Settings';
import World_Map_Tabs from './World_Map_Tabs';
import { MODES, type World_Map_Page_Settings } from './worldMapSettings';
import {
  MAX_TABS,
  newTabId,
  readTabs,
  START_VIEW,
  TABS_KEY,
  type World_Map_Tab,
  type World_Map_View,
} from './worldMapTabs';
import {
  basesInCountry,
  cablesAt,
  COUNTRY_CENTERS,
  countryName,
  eventsInCountry,
  nearCountryCenter,
  threatLabel,
  type Country_Feature,
} from './worldMapData';
import { readWorldMapColors, type World_Map_Colors } from './worldMapStyle';
import './World_Map.scss';

const QUARTER_MS = 15 * 60_000;
// As listas vazias com os cabos escondidos (sempre as mesmas, para o mapa não refazer as camadas)
const NO_CABLES: Submarine_Cable[] = [];
const NO_LANDINGS: Cable_Landing[] = [];
const NO_SANCTIONS = new Map<string, Country_Sanctions>();
const NO_FIRES: Fire[] = [];
const NO_THREATS: Cyber_Threat[] = [];
const NO_VICTIMS: Ransomware_Victim[] = [];
const NO_ATTACKS: Attack_Pair[] = [];

// O que tem o popup aberto: um evento, uma base, um cabo (e onde se clicou nele) ou um ponto de chegada
type Selection =
  | { type: 'event'; item: World_Event }
  | { type: 'base'; item: Military_Base }
  | { type: 'cable'; item: Submarine_Cable; at: [number, number] }
  | { type: 'landing'; item: Cable_Landing }
  | { type: 'fire'; item: Fire }
  | { type: 'threat'; item: Cyber_Threat }
  | { type: 'victim'; item: Ransomware_Victim }
  | { type: 'attack'; item: Attack_Pair };

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

// Um grupo de botões em que só um fica escolhido
function Choice<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="World_Map_Choice" role="group" aria-label={props.label}>
      {props.options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === props.value ? 'Active' : ''}
          aria-pressed={option.value === props.value}
          disabled={option.disabled}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Mercados → Mapa do mundo: o que está a acontecer (GDELT) no globo, com o país e o evento ao clicar. */
const World_Map = () => {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  // Os separadores (cada um com as escolhas e a vista dele) ficam no browser; as escolhas de agora são as do aberto
  const [tabsState, setTabsState] = useState(readTabs);
  const activeTab = tabsState.tabs.find((tab) => tab.id === tabsState.active) ?? tabsState.tabs[0];
  const settings = activeTab.settings;
  // A vista com que o mapa abriu (a do separador aberto ao entrar) e para onde vai ao mudar de separador
  const [initialView] = useState(() => activeTab.view);
  const [goTo, setGoTo] = useState<{ view: World_Map_View; key: number } | null>(null);
  const { data, loading } = useWorldEvents();
  const [colors, setColors] = useState<World_Map_Colors | null>(null);
  const [country, setCountry] = useState<Country_Feature | null>(null);
  // O ponto ou o cabo com o popup aberto (um de cada vez)
  const [picked, setSelected] = useState<Selection | null>(null);
  const [focus, setFocus] = useState<World_Map_Focus | null>(null);
  const language = i18n.language.startsWith('pt') ? 'pt' : 'en';
  // As bases só se pedem com algum tipo à vista
  const basesOn = settings.hiddenBaseKinds.length < MILITARY_BASE_KINDS.length;
  const militaryBases = useMilitaryBases(basesOn, language);
  // Os cabos e os pontos de chegada só se pedem com um deles à vista
  const submarineCables = useSubmarineCables(settings.cables || settings.landings);
  const sanctionsData = useSanctions(settings.sanctions);
  const sanctions = settings.sanctions ? sanctionsData.byCountry : NO_SANCTIONS;
  const firesData = useFires(settings.fires);
  const fires = settings.fires ? firesData.fires : NO_FIRES;
  // As ameaças só se pedem com alguma coisa delas à vista
  const threatsOn = settings.threats && settings.hiddenThreatCategories.length < THREAT_LAYERS.length;
  const threatsData = useCyberThreats(threatsOn);
  const threats = useMemo(
    () =>
      threatsOn
        ? threatsData.threats.filter((item) => !settings.hiddenThreatCategories.includes(item.category))
        : NO_THREATS,
    [threatsOn, threatsData.threats, settings.hiddenThreatCategories],
  );
  const victims =
    threatsOn && !settings.hiddenThreatCategories.includes('ransomware') ? threatsData.victims : NO_VICTIMS;
  const attacks = threatsOn && !settings.hiddenThreatCategories.includes('ddos') ? threatsData.attacks : NO_ATTACKS;

  useEffect(() => {
    // Sem espaço ou com o armazenamento desligado, o mapa continua (só não fica gravado)
    try {
      localStorage.setItem(TABS_KEY, JSON.stringify(tabsState));
    } catch {
      /* sem gravar */
    }
  }, [tabsState]);

  // As cores leem-se dos tokens depois de o tema estar aplicado no <html>
  useEffect(() => {
    const frame = requestAnimationFrame(() => setColors(readWorldMapColors(document.documentElement)));
    return () => cancelAnimationFrame(frame);
  }, [theme]);

  // O mapa de calor do deck.gl só se desenha no plano: nessa vista o globo desliga-se
  const globe = settings.globe && settings.mode !== 'heat';

  // Muda o separador aberto (as escolhas e a vista gravam-se nele)
  const patchActive = useCallback(
    (patch: (tab: World_Map_Tab) => Partial<World_Map_Tab>) =>
      setTabsState((current) => ({
        ...current,
        tabs: current.tabs.map((tab) => (tab.id === current.active ? { ...tab, ...patch(tab) } : tab)),
      })),
    [],
  );
  const update = useCallback(
    (patch: Partial<World_Map_Page_Settings>) => patchActive((tab) => ({ settings: { ...tab.settings, ...patch } })),
    [patchActive],
  );
  const saveView = useCallback((view: World_Map_View) => patchActive(() => ({ view })), [patchActive]);

  // Abrir outro separador fecha o país e o popup e leva o mapa à vista dele
  const openTab = useCallback((tab: World_Map_Tab) => {
    setSelected(null);
    setCountry(null);
    setGoTo({ view: tab.view ?? START_VIEW, key: Date.now() });
  }, []);
  const selectTab = (id: string) => {
    const tab = tabsState.tabs.find((item) => item.id === id);
    if (!tab || id === tabsState.active) return;
    setTabsState((current) => ({ ...current, active: id }));
    openTab(tab);
  };
  // Um separador novo começa com as escolhas e a vista do aberto
  const addTab = (from: World_Map_Tab, name: string) => {
    if (tabsState.tabs.length >= MAX_TABS) return;
    const tab: World_Map_Tab = { ...from, id: newTabId(), name, pinned: true };
    setTabsState((current) => {
      const index = current.tabs.findIndex((item) => item.id === from.id);
      const tabs = [...current.tabs];
      tabs.splice(index + 1, 0, tab);
      return { active: tab.id, tabs };
    });
  };
  const createTab = () => addTab(activeTab, t('worldMap.tabDefaultName', { count: tabsState.tabs.length + 1 }));
  const duplicateTab = (id: string) => {
    const tab = tabsState.tabs.find((item) => item.id === id);
    if (tab) addTab(tab, t('worldMap.tabCopyName', { name: tab.name || t('worldMap.tabFirstName') }));
  };
  const renameTab = (id: string, name: string) =>
    setTabsState((current) => ({
      ...current,
      tabs: current.tabs.map((tab) => (tab.id === id ? { ...tab, name } : tab)),
    }));
  const togglePin = (id: string) =>
    setTabsState((current) => ({
      ...current,
      tabs: current.tabs.map((tab) => (tab.id === id ? { ...tab, pinned: !tab.pinned } : tab)),
    }));
  // Eliminar o aberto abre o do lado
  const deleteTab = (id: string) => {
    const tabs = tabsState.tabs.filter((tab) => tab.id !== id);
    if (!tabs.length) return;
    if (id === tabsState.active) {
      const index = tabsState.tabs.findIndex((tab) => tab.id === id);
      const next = tabs[Math.min(index, tabs.length - 1)];
      setTabsState({ active: next.id, tabs });
      openTab(next);
    } else setTabsState((current) => ({ ...current, tabs: current.tabs.filter((tab) => tab.id !== id) }));
  };

  // Os da janela escolhida (vieram as três de uma vez: mudar de janela não volta a pedir)
  const windowEvents = useMemo(() => {
    if (!data) return [];
    const from = data.windows[settings.hours]?.from ?? 0;
    return data.events.filter((item) => item.t >= from);
  }, [data, settings.hours]);
  // E, desses, os das ações que estão à vista nas Camadas
  const events = useMemo(() => {
    if (!settings.hiddenRoots.length) return windowEvents;
    const hidden = new Set(settings.hiddenRoots);
    return windowEvents.filter((item) => !hidden.has(item.root));
  }, [windowEvents, settings.hiddenRoots]);
  // Os do último quarto de hora, que pulsam (os 300 de mais menções)
  const latest = useMemo(() => {
    if (!settings.pulse || !data?.updatedAt) return [];
    return events.filter((item) => item.t >= data.updatedAt! - QUARTER_MS / 2).slice(0, 300);
  }, [events, data, settings.pulse]);
  const countryEvents = useMemo(() => (country ? eventsInCountry(country, events) : []), [country, events]);
  const bases = useMemo(() => {
    if (!basesOn) return [];
    const hidden = new Set(settings.hiddenBaseKinds);
    return militaryBases.bases.filter((item) => !hidden.has(item.kind));
  }, [basesOn, militaryBases.bases, settings.hiddenBaseKinds]);
  const countryBases = useMemo(() => (country ? basesInCountry(country, bases) : []), [country, bases]);
  // As ameaças do país: os pontos pelo país do IP, as vítimas e os ataques em que ele é a origem ou o alvo
  const countryCyber = useMemo(() => {
    const id = country?.id === undefined ? null : String(country.id);
    if (!id) return { threats: NO_THREATS, victims: NO_VICTIMS, attacks: NO_ATTACKS };
    return {
      threats: threats.filter((item) => item.country === id),
      victims: victims.filter((item) => item.country === id),
      attacks: attacks.filter((item) => item.origin === id || item.target === id),
    };
  }, [country, threats, victims, attacks]);
  const cables = settings.cables ? submarineCables.cables : NO_CABLES;
  const landings = settings.landings ? submarineCables.landings : NO_LANDINGS;

  // O escolhido só vale enquanto está à vista: esconder a camada dele, mudar de janela ou de modo, ou uma
  // atualização que o tira, fecha o popup e o anel (sem isso ficavam num mapa vazio)
  const selected = useMemo((): Selection | null => {
    if (!picked) return null;
    switch (picked.type) {
      case 'event':
        return settings.mode === 'points' && events.some((item) => item.id === picked.item.id) ? picked : null;
      case 'base':
        return bases.some((item) => item.id === picked.item.id) ? picked : null;
      case 'cable':
        return cables.some((item) => item.id === picked.item.id) ? picked : null;
      case 'landing':
        return landings.some((item) => item.id === picked.item.id) ? picked : null;
      case 'fire':
        return fires.some(
          (item) => item.lon === picked.item.lon && item.lat === picked.item.lat && item.t === picked.item.t,
        )
          ? picked
          : null;
      case 'threat':
        return threats.some(
          (item) =>
            item.source === picked.item.source &&
            item.host === picked.item.host &&
            item.port === picked.item.port &&
            item.category === picked.item.category,
        )
          ? picked
          : null;
      case 'victim':
        return victims.some((item) => item.group === picked.item.group && item.victim === picked.item.victim)
          ? picked
          : null;
      case 'attack':
        return attacks.some(
          (item) =>
            item.layer === picked.item.layer &&
            item.origin === picked.item.origin &&
            item.target === picked.item.target,
        )
          ? picked
          : null;
    }
  }, [picked, settings.mode, events, bases, cables, landings, fires, threats, victims, attacks]);
  const event = selected?.type === 'event' ? selected.item : null;
  const base = selected?.type === 'base' ? selected.item : null;
  const cable = selected?.type === 'cable' ? selected.item : null;
  const fire = selected?.type === 'fire' ? selected.item : null;
  const threat = selected?.type === 'threat' ? selected.item : null;

  const chooseCountry = useCallback((next: Country_Feature) => {
    setSelected(null);
    setCountry(next);
  }, []);

  // Um ponto (evento ou base) abre-se num popup no próprio sítio; da lista do país, o mapa voa até lá
  const openEvent = useCallback((next: World_Event, fly = false) => {
    setSelected({ type: 'event', item: next });
    if (fly) setFocus({ lon: next.lon, lat: next.lat, zoom: 5, key: Date.now() });
  }, []);

  const openBase = useCallback((next: Military_Base, fly = false) => {
    setSelected({ type: 'base', item: next });
    if (fly) setFocus({ lon: next.lon, lat: next.lat, zoom: 7, key: Date.now() });
  }, []);

  // Um cabo abre o popup onde se clicou nele; um ponto de chegada, no sítio dele
  const openCable = useCallback(
    (next: Submarine_Cable, at: [number, number]) => setSelected({ type: 'cable', item: next, at }),
    [],
  );
  const openLanding = useCallback((next: Cable_Landing) => setSelected({ type: 'landing', item: next }), []);

  const openFire = useCallback((next: Fire) => setSelected({ type: 'fire', item: next }), []);
  const openThreat = useCallback((next: Cyber_Threat, fly = false) => {
    setSelected({ type: 'threat', item: next });
    if (fly) setFocus({ lon: next.lon, lat: next.lat, zoom: 7, key: Date.now() });
  }, []);
  const openVictim = useCallback((next: Ransomware_Victim, fly = false) => {
    setSelected({ type: 'victim', item: next });
    const at = nearCountryCenter(next.country, next.seed);
    if (fly && at) setFocus({ lon: at[0], lat: at[1], zoom: 4, key: Date.now() });
  }, []);
  const openAttack = useCallback((next: Attack_Pair) => setSelected({ type: 'attack', item: next }), []);
  const closePopup = useCallback(() => setSelected(null), []);

  const popup = useMemo(() => {
    if (!selected) return null;
    switch (selected.type) {
      case 'event':
        return {
          lon: selected.item.lon,
          lat: selected.item.lat,
          key: `event:${selected.item.id}`,
          content: <Event_Card event={selected.item} />,
        };
      case 'base':
        return {
          lon: selected.item.lon,
          lat: selected.item.lat,
          key: `base:${selected.item.id}`,
          content: <Base_Card base={selected.item} />,
        };
      case 'cable':
        return {
          lon: selected.at[0],
          lat: selected.at[1],
          key: `cable:${selected.item.id}:${selected.at.join(',')}`,
          content: <Cable_Card cable={selected.item} />,
        };
      case 'fire':
        return {
          lon: selected.item.lon,
          lat: selected.item.lat,
          key: `fire:${selected.item.lon},${selected.item.lat},${selected.item.t}`,
          content: <Fire_Card fire={selected.item} source={firesData.source} />,
        };
      case 'threat':
        return {
          lon: selected.item.lon,
          lat: selected.item.lat,
          key: `threat:${selected.item.source}:${selected.item.host}:${selected.item.port ?? ''}`,
          content: <Threat_Card threat={selected.item} />,
        };
      case 'victim': {
        const at = nearCountryCenter(selected.item.country, selected.item.seed);
        if (!at) return null;
        return {
          lon: at[0],
          lat: at[1],
          key: `victim:${selected.item.group}:${selected.item.victim}`,
          content: <Victim_Card victim={selected.item} />,
        };
      }
      case 'attack': {
        // O popup fica no alvo, onde a linha chega
        const at = COUNTRY_CENTERS.get(selected.item.target);
        if (!at) return null;
        return {
          lon: at[0],
          lat: at[1],
          key: `attack:${selected.item.layer}:${selected.item.origin}:${selected.item.target}`,
          content: <Attack_Card attack={selected.item} />,
        };
      }
      case 'landing': {
        const landing = selected.item;
        return {
          lon: landing.lon,
          lat: landing.lat,
          key: `landing:${landing.id}`,
          content: (
            <Landing_Card
              landing={landing}
              cables={cablesAt(submarineCables.cables, landing)}
              onCable={(next) => openCable(next, [landing.lon, landing.lat])}
            />
          ),
        };
      }
    }
  }, [selected, submarineCables.cables, openCable, firesData.source]);

  const locale = localeOf(i18n.language);
  const number = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const fireTime = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
    [locale],
  );

  const tooltip = useCallback(
    (info: PickingInfo) => {
      const object = info.object as Record<string, unknown> | undefined;
      if (!object) return null;
      if (info.layer?.id === 'countries') {
        const feature = object as unknown as Country_Feature;
        const countrySanctions = sanctions.get(String(feature.id));
        const name = `<strong>${escapeHtml(String(feature.properties.name))}</strong>`;
        if (!countrySanctions) return name;
        const by = [...new Set(countrySanctions.regimes.flatMap((regime) => regime.by))]
          .map((who) => t(`worldMap.sanctionBy_${who}`))
          .join(', ');
        return `${name}<br>${escapeHtml(
          t('worldMap.sanctionTooltip', { count: countrySanctions.regimes.length, by }),
        )}<br>${escapeHtml(t(`worldMap.sanctionLevel_${countrySanctions.level}`))}`;
      }
      if (info.layer?.id === 'hex') {
        const count = (object as { count?: number }).count ?? 0;
        return escapeHtml(t('worldMap.hexTooltip', { count }));
      }
      if (info.layer?.id === 'bases') {
        const item = object as unknown as Military_Base;
        return [
          `<strong>${escapeHtml(item.name)}</strong>`,
          escapeHtml(t(`worldMap.baseKind_${item.kind}`)),
          item.operator
            ? escapeHtml(item.foreign ? `${item.operator} (${t('worldMap.baseForeign')})` : item.operator)
            : null,
        ]
          .filter(Boolean)
          .join('<br>');
      }
      if (info.layer?.id === 'cables')
        return `<strong>${escapeHtml((object as unknown as { cable: Submarine_Cable }).cable.name)}</strong>`;
      if (info.layer?.id === 'fires') {
        const item = object as unknown as Fire;
        return `<strong>${escapeHtml(t('worldMap.fireKicker'))}</strong><br>${escapeHtml(
          t('worldMap.fireTooltip', { frp: number.format(item.frp), time: fireTime.format(item.t) }),
        )}`;
      }
      if (info.layer?.id === 'ransomware') {
        const item = object as unknown as Ransomware_Victim;
        return `<strong>${escapeHtml(item.victim)}</strong><br>${escapeHtml(
          t('worldMap.victimTooltip', { group: item.group, country: countryName(item.country) }),
        )}`;
      }
      if (info.layer?.id === 'ddos') {
        const item = object as unknown as Attack_Pair;
        return `<strong>${escapeHtml(`${countryName(item.origin)} → ${countryName(item.target)}`)}</strong><br>${escapeHtml(
          t(`worldMap.ddosTooltip_${item.layer}`, { value: number.format(item.value) }),
        )}`;
      }
      if (info.layer?.id === 'threats') {
        const item = object as unknown as Cyber_Threat;
        return [
          `<strong>${escapeHtml(threatLabel(item, t))}</strong>`,
          escapeHtml(t(`worldMap.threatCategory_${item.category}`)),
          escapeHtml([item.host, item.city].filter(Boolean).join(' · ')),
        ].join('<br>');
      }
      if (info.layer?.id === 'landings')
        return `<strong>${escapeHtml((object as unknown as Cable_Landing).name)}</strong><br>${escapeHtml(
          t('worldMap.landingKicker'),
        )}`;
      const item = object as unknown as World_Event;
      if (typeof item.root !== 'string') return null;
      const actors = [item.actor1, item.actor2].filter(Boolean).join(' → ');
      return [
        `<strong>${escapeHtml(t(`worldMap.root_${item.root}`))}</strong>`,
        actors ? escapeHtml(actors) : null,
        escapeHtml(item.place),
        escapeHtml(t('worldMap.mentionsCount', { count: item.mentions })),
      ]
        .filter(Boolean)
        .join('<br>');
    },
    [t, sanctions, number, fireTime],
  );

  const updated = data?.updatedAt
    ? new Intl.DateTimeFormat(localeOf(i18n.language), { hour: '2-digit', minute: '2-digit' }).format(data.updatedAt)
    : null;

  return (
    <div className="World_Map_Page">
      <World_Map_Tabs
        tabs={tabsState.tabs}
        active={activeTab.id}
        onSelect={selectTab}
        onCreate={createTab}
        onDuplicate={duplicateTab}
        onRename={renameTab}
        onTogglePin={togglePin}
        onDelete={deleteTab}
      />
      <div className="World_Map">
        {colors && (
          <World_Map_Canvas
            events={events}
            latest={latest}
            mode={settings.mode}
            globe={globe}
            arcs={settings.arcs}
            dayNight={settings.dayNight}
            colors={colors}
            language={language}
            selectedCountry={country}
            selectedEvent={event}
            bases={bases}
            selectedBase={base}
            cables={cables}
            landings={landings}
            selectedCable={cable}
            sanctions={sanctions}
            fires={fires}
            selectedFire={fire}
            threats={threats}
            selectedThreat={threat}
            victims={victims}
            attacks={attacks}
            focus={focus}
            initialView={initialView}
            goTo={goTo}
            onViewChange={saveView}
            popup={popup}
            onCountry={chooseCountry}
            onEvent={openEvent}
            onBase={openBase}
            onCable={openCable}
            onLanding={openLanding}
            onFire={openFire}
            onThreat={openThreat}
            onVictim={openVictim}
            onAttack={openAttack}
            onPopupClose={closePopup}
            tooltip={tooltip}
          />
        )}

        <div className="World_Map_Toolbar">
          <Choice
            label={t('worldMap.window')}
            value={settings.hours}
            options={WORLD_EVENT_HOURS.map((hours) => ({ value: hours, label: t('worldMap.hours', { count: hours }) }))}
            onChange={(hours) => update({ hours })}
          />
          <Choice
            label={t('worldMap.view')}
            value={settings.mode}
            options={MODES.map((mode) => ({ value: mode, label: t(`worldMap.mode_${mode}`) }))}
            onChange={(mode) => update({ mode })}
          />
          <Choice
            label={t('worldMap.projection')}
            value={globe ? 'globe' : 'flat'}
            options={[
              { value: 'globe', label: t('worldMap.globe'), disabled: settings.mode === 'heat' },
              { value: 'flat', label: t('worldMap.flat') },
            ]}
            onChange={(value) => update({ globe: value === 'globe' })}
          />
        </div>

        <div className="World_Map_Bottom">
          <World_Map_Layers
            settings={settings}
            events={windowEvents}
            bases={militaryBases.bases}
            basesLoading={militaryBases.loading}
            basesFailed={militaryBases.failed}
            cables={submarineCables.cables}
            landings={submarineCables.landings}
            cablesLoading={submarineCables.loading}
            cablesFailed={submarineCables.failed}
            sanctionedCount={sanctionsData.byCountry.size}
            sanctionsLoading={sanctionsData.loading}
            sanctionsFailed={sanctionsData.failed}
            fires={firesData.fires}
            firesLoading={firesData.loading}
            firesFailed={firesData.failed}
            threats={threatsData.threats}
            victims={threatsData.victims}
            attacks={threatsData.attacks}
            threatSources={threatsData.sources}
            threatsPending={threatsData.pending}
            threatsLoading={threatsData.loading}
            threatsFailed={threatsData.failed}
            onChange={update}
          />
          <World_Map_Settings settings={settings} onChange={update} />
          <span className="World_Map_Status">
            {loading && !data ? t('worldMap.loading') : updated ? t('worldMap.updatedAt', { time: updated }) : ''}
          </span>
        </div>

        {country && (
          <World_Map_Panel
            hours={settings.hours}
            country={country}
            countryEvents={countryEvents}
            countryBases={countryBases}
            countrySanctions={country ? (sanctions.get(String(country.id)) ?? null) : null}
            onEvent={(next) => openEvent(next, true)}
            onBase={(next) => openBase(next, true)}
            countryCyber={countryCyber}
            onThreat={(next) => openThreat(next, true)}
            onVictim={(next) => openVictim(next, true)}
            onAttack={openAttack}
            onClose={() => setCountry(null)}
          />
        )}
      </div>
    </div>
  );
};

export default World_Map;

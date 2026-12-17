import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ArcLayer, GeoJsonLayer, IconLayer, PathLayer, ScatterplotLayer } from '@deck.gl/layers';
import { HeatmapLayer, HexagonLayer } from '@deck.gl/aggregation-layers';
import type { Layer, PickingInfo } from '@deck.gl/core';
import type { World_Event } from '../../../../Hooks/Markets/useWorldEvents';
import type { Military_Base } from '../../../../Hooks/Markets/useMilitaryBases';
import type { Cable_Landing, Submarine_Cable } from '../../../../Hooks/Markets/useSubmarineCables';
import type { Country_Sanctions } from '../../../../Hooks/Markets/useSanctions';
import { fireLevel, type Fire } from '../../../../Hooks/Markets/useFires';
import type { Attack_Pair, Cyber_Threat, Ransomware_Victim } from '../../../../Hooks/Markets/useCyberThreats';
import { COUNTRY_CENTERS, nearCountryCenter } from './worldMapData';
import { baseSymbolUrl } from './baseSymbols';
import { NIGHT_COORDINATES, nightImageUrl } from './worldMapNight';
import { buildWorldMapStyle, type World_Map_Colors } from './worldMapStyle';
import { DRAW_COUNTRIES, type Country_Feature } from './worldMapData';
import type { World_Map_View } from './worldMapTabs';

// Como se veem os eventos: um ponto cada, um mapa de calor ou colunas de hexágonos em 3D
export type World_Map_Mode = 'points' | 'heat' | 'hex';

// Para onde o mapa voa (a chave muda a cada pedido, mesmo para o mesmo sítio)
export interface World_Map_Focus {
  lon: number;
  lat: number;
  zoom: number;
  key: number;
}

interface World_Map_Canvas_Props {
  events: World_Event[];
  // Os mais recentes (o último quarto de hora), que pulsam
  latest: World_Event[];
  mode: World_Map_Mode;
  globe: boolean;
  arcs: boolean;
  // A sombra da noite (com o crepúsculo), por baixo dos nomes
  dayNight: boolean;
  colors: World_Map_Colors;
  language: string;
  selectedCountry: Country_Feature | null;
  selectedEvent: World_Event | null;
  // As bases militares à vista (com os tipos escolhidos nas Camadas) e a escolhida
  bases: Military_Base[];
  selectedBase: Military_Base | null;
  // Os cabos submarinos e os pontos de chegada (vazios quando escondidos nas Camadas) e o cabo escolhido
  cables: Submarine_Cable[];
  landings: Cable_Landing[];
  selectedCable: Submarine_Cable | null;
  // As sanções por país (o id numérico; vazio quando escondidas nas Camadas)
  sanctions: Map<string, Country_Sanctions>;
  // Os focos de incêndio (vazio quando escondidos) e o escolhido
  fires: Fire[];
  selectedFire: Fire | null;
  threats: Cyber_Threat[];
  selectedThreat: Cyber_Threat | null;
  victims: Ransomware_Victim[];
  attacks: Attack_Pair[];
  focus: World_Map_Focus | null;
  // A vista com que o mapa abre (a do separador), para onde vai ao mudar de separador (a chave muda a cada mudança) e
  // quem fica a saber cada vez que o mapa para de mexer
  initialView: World_Map_View | null;
  goTo: { view: World_Map_View; key: number } | null;
  onViewChange: (view: World_Map_View) => void;
  onCountry: (country: Country_Feature) => void;
  onEvent: (event: World_Event) => void;
  onBase: (base: Military_Base) => void;
  // O cabo e o sítio onde se clicou nele (o popup abre aí)
  onCable: (cable: Submarine_Cable, at: [number, number]) => void;
  onLanding: (landing: Cable_Landing) => void;
  onFire: (fire: Fire) => void;
  onThreat: (threat: Cyber_Threat) => void;
  onVictim: (victim: Ransomware_Victim) => void;
  onAttack: (attack: Attack_Pair) => void;
  // O popup do ponto escolhido (evento ou base), preso ao sítio dele; a chave muda a cada ponto
  popup: { lon: number; lat: number; key: string; content: ReactNode } | null;
  onPopupClose: () => void;
  tooltip: (info: PickingInfo) => string | null;
}

// Os arcos (de onde é quem fez a onde é o outro): só os de mais menções, para não virar uma teia
const MAX_ARCS = 1500;
// No globo os pontos ficam esta altura (m) acima da superfície: colados a ela, a profundidade dos dois luta e os pontos
// saem às riscas e meio cortados. À beira do globo são uns píxeis; no centro, nada
const GLOBE_LIFT_M = 20_000;
// O pulso dos mais recentes: uma volta em 2 s
const PULSE_MS = 2000;
// A vista de partida e a do globo
const START = { center: [15, 25] as [number, number], zoom: 2.1 };

// O raio de um ponto em píxeis, pela raiz das menções (1,5 a 10)
const pointRadius = (event: World_Event) => Math.min(10, 1.5 + Math.sqrt(event.mentions) * 0.6);
// No globo, o que o deck.gl desenha fica por cima da terra (sem isto, o contorno do país some-se aos bocados)
const ON_TOP = { depthCompare: 'always' } as const;
// O tamanho de um símbolo de base: em metros, para crescer com o zoom, entre 10 e 24 píxeis
const BASE_SIZE_METERS = 40_000;

// Um traçado de um cabo (um cabo tem vários: os ramos até cada ponto de chegada)
interface Cable_Path {
  cable: Submarine_Cable;
  path: [number, number][];
}
// A noite volta a desenhar-se de minuto a minuto (a linha anda ~0,25° por minuto)
const NIGHT_REFRESH_MS = 60_000;

const World_Map_Canvas = (props: World_Map_Canvas_Props) => {
  const {
    events,
    latest,
    mode,
    globe,
    arcs,
    dayNight,
    colors,
    language,
    selectedCountry,
    selectedEvent,
    bases,
    selectedBase,
    cables,
    landings,
    selectedCable,
    sanctions,
    fires,
    selectedFire,
    threats,
    selectedThreat,
    victims,
    attacks,
    focus,
  } = props;
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  // As funções de fora mudam a cada render: o mapa lê sempre as de agora
  const handlers = useRef(props);
  useLayoutEffect(() => {
    handlers.current = props;
  });
  // A vista (centro, zoom, inclinação) passa de um mapa para o seguinte quando o tema muda
  const viewRef = useRef<World_Map_View>(props.initialView ?? { ...START, pitch: 0, bearing: 0 });

  // O mapa: um por tema e língua (o estilo é feito das cores deles)
  useEffect(() => {
    if (!containerRef.current) return;
    const view = viewRef.current;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildWorldMapStyle(colors, language, handlers.current.globe),
      center: view.center,
      zoom: view.zoom,
      pitch: view.pitch,
      bearing: view.bearing,
      maxPitch: 70,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    const overlay = new MapboxOverlay({
      interleaved: true,
      layers: [],
      // As linhas finas (cabos, arcos) e os pontos pequenos apanham-se com o rato a uns píxeis
      pickingRadius: 5,
      // Um clique num país abre-o; num ponto ou arco, o evento; num símbolo, a base
      onClick: (info) => {
        // Um clique no mar (sem nada por baixo) fecha o popup
        if (!info.object) {
          handlers.current.onPopupClose();
          return;
        }
        if (info.layer?.id === 'countries') handlers.current.onCountry(info.object as Country_Feature);
        else if (info.layer?.id === 'events' || info.layer?.id === 'arcs')
          handlers.current.onEvent(info.object as World_Event);
        else if (info.layer?.id === 'bases') handlers.current.onBase(info.object as Military_Base);
        else if (info.layer?.id === 'cables' && info.coordinate)
          handlers.current.onCable((info.object as Cable_Path).cable, [info.coordinate[0], info.coordinate[1]]);
        else if (info.layer?.id === 'landings') handlers.current.onLanding(info.object as Cable_Landing);
        else if (info.layer?.id === 'fires') handlers.current.onFire(info.object as Fire);
        else if (info.layer?.id === 'threats') handlers.current.onThreat(info.object as Cyber_Threat);
        else if (info.layer?.id === 'ransomware') handlers.current.onVictim(info.object as Ransomware_Victim);
        else if (info.layer?.id === 'ddos') handlers.current.onAttack(info.object as Attack_Pair);
      },
      getTooltip: (info) => {
        const html = handlers.current.tooltip(info);
        return html ? { html, className: 'World_Map_Tooltip' } : null;
      },
    });
    map.addControl(overlay);
    map.on('moveend', () => {
      const center = map.getCenter();
      viewRef.current = {
        center: [center.lng, center.lat],
        zoom: map.getZoom(),
        pitch: map.getPitch(),
        bearing: map.getBearing(),
      };
      handlers.current.onViewChange(viewRef.current);
    });
    mapRef.current = map;
    overlayRef.current = overlay;
    return () => {
      overlayRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, [colors, language]);

  // A noite: uma imagem do MapLibre por baixo dos nomes (e do que o deck.gl desenha), igual no globo e no plano
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !dayNight) return;
    const draw = () => {
      const url = nightImageUrl(Date.now(), colors.night);
      const source = map.getSource('night') as maplibregl.ImageSource | undefined;
      if (source) {
        source.updateImage({ url, coordinates: NIGHT_COORDINATES });
        return;
      }
      map.addSource('night', { type: 'image', url, coordinates: NIGHT_COORDINATES });
      map.addLayer(
        {
          id: 'night',
          type: 'raster',
          source: 'night',
          paint: { 'raster-fade-duration': 0, 'raster-resampling': 'linear' },
        },
        'label-city',
      );
    };
    // Com o estilo ainda a carregar o addSource recusa: entra quando ele acabar
    try {
      draw();
    } catch {
      map.once('style.load', draw);
    }
    const timer = window.setInterval(() => {
      try {
        draw();
      } catch {
        // O mapa está a ser refeito (tema ou língua): o efeito volta a correr com o novo
      }
    }, NIGHT_REFRESH_MS);
    return () => {
      window.clearInterval(timer);
      map.off('style.load', draw);
      // O mapa pode já ter sido removido (mudou o tema): aí não há nada a tirar
      if (mapRef.current !== map) return;
      try {
        if (map.getLayer('night')) map.removeLayer('night');
        if (map.getSource('night')) map.removeSource('night');
      } catch {
        // Estilo a meio de carregar
      }
    };
  }, [dayNight, colors, language]);

  // O popup: um do MapLibre (segue o ponto ao mexer o mapa, no globo e no plano) com o conteúdo do React lá dentro
  const [popupNode] = useState(() => document.createElement('div'));
  const popupKey = props.popup?.key ?? null;
  useEffect(() => {
    const map = mapRef.current;
    const at = handlers.current.popup;
    if (!map || !at) return;
    const popup = new maplibregl.Popup({
      className: 'World_Map_Popup',
      maxWidth: '340px',
      offset: 14,
      closeOnClick: false,
      focusAfterOpen: false,
    })
      .setLngLat([at.lon, at.lat])
      .setDOMContent(popupNode)
      .addTo(map);
    const onClose = () => handlers.current.onPopupClose();
    popup.on('close', onClose);
    return () => {
      // Tirado por outro ponto (ou ao refazer o mapa): sem avisar, senão fechava o novo
      popup.off('close', onClose);
      popup.remove();
    };
  }, [popupKey, popupNode, colors, language]);

  // Globo ou plano, sem refazer o mapa
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => map.setProjection({ type: globe ? 'globe' : 'mercator' });
    if (map.isStyleLoaded()) apply();
    else map.once('style.load', apply);
  }, [globe]);

  // Os hexágonos pedem o mapa inclinado; os outros modos voltam a direito. Só ao mudar de modo: ao abrir fica a
  // inclinação guardada na vista do separador
  const lastMode = useRef(mode);
  useEffect(() => {
    if (lastMode.current === mode) return;
    lastMode.current = mode;
    mapRef.current?.easeTo({ pitch: mode === 'hex' ? 45 : 0, duration: 800 });
  }, [mode]);

  useEffect(() => {
    if (focus) mapRef.current?.flyTo({ center: [focus.lon, focus.lat], zoom: focus.zoom, speed: 1.4 });
  }, [focus]);

  // Outro separador: o mapa vai para a vista dele
  const goTo = props.goTo;
  useEffect(() => {
    if (goTo)
      mapRef.current?.flyTo({
        center: goTo.view.center,
        zoom: goTo.view.zoom,
        pitch: goTo.view.pitch,
        bearing: goTo.view.bearing,
        speed: 2.2,
      });
  }, [goTo]);

  // Os traçados de todos os cabos numa lista (para o PathLayer)
  const cablePaths = useMemo(
    () => cables.flatMap((cable) => cable.paths.map((path): Cable_Path => ({ cable, path }))),
    [cables],
  );

  // Os países com sanções (pintados por baixo dos outros)
  // Os países com os anéis que passam as 180° desdobrados (a Rússia, as Fiji): sem isso o globo pintava a volta ao polo
  // e o plano uma faixa de uma ponta à outra
  const countries = DRAW_COUNTRIES;
  const sanctioned = useMemo(
    () => countries.filter((country) => sanctions.has(String(country.id))),
    [countries, sanctions],
  );

  const lift = globe ? GLOBE_LIFT_M : 0;

  // As camadas que não mexem a cada frame
  const layers = useMemo(() => {
    // Pelo próprio país (alguns do world-atlas não têm id: a Somalilândia, o Kosovo…)
    const selectedName = selectedCountry?.properties.name ?? null;
    const list: Layer[] = [];
    if (sanctioned.length) {
      list.push(
        new GeoJsonLayer<{ name: string }>({
          id: 'sanctions',
          data: sanctioned as never,
          filled: true,
          stroked: false,
          getFillColor: (country) =>
            colors.sanction[sanctions.get(String((country as Country_Feature).id))?.level ?? 'targeted'],
          parameters: ON_TOP,
          updateTriggers: { getFillColor: [sanctions, colors] },
        }),
      );
    }
    list.push(
      new GeoJsonLayer<{ name: string }>({
        id: 'countries',
        data: countries as never,
        pickable: true,
        stroked: true,
        filled: true,
        autoHighlight: true,
        highlightColor: colors.countryHover,
        getFillColor: (country) =>
          (country as Country_Feature).properties.name === selectedName ? colors.countrySelected : [0, 0, 0, 0],
        getLineColor: (country) =>
          (country as Country_Feature).properties.name === selectedName ? colors.countryOutline : [0, 0, 0, 0],
        lineWidthUnits: 'pixels',
        getLineWidth: 2,
        parameters: ON_TOP,
        updateTriggers: { getFillColor: [selectedName, colors], getLineColor: [selectedName, colors] },
      }),
    );

    // Os cabos por baixo dos eventos e das bases, cada um na cor da TeleGeography (é assim que se distinguem)
    if (cablePaths.length) {
      list.push(
        new PathLayer<Cable_Path>({
          id: 'cables',
          data: cablePaths,
          getPath: (item) => item.path,
          getColor: (item) => [...item.cable.color, 190] as never,
          getWidth: 1.5,
          widthUnits: 'pixels',
          widthMinPixels: 1,
          capRounded: true,
          jointRounded: true,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 160],
          wrapLongitude: !globe,
        }),
      );
    }
    if (selectedCable) {
      list.push(
        new PathLayer<[number, number][]>({
          id: 'selected-cable',
          data: selectedCable.paths,
          getPath: (path) => path,
          getColor: colors.countryOutline,
          getWidth: 3.5,
          widthUnits: 'pixels',
          capRounded: true,
          jointRounded: true,
          wrapLongitude: !globe,
        }),
      );
    }
    if (landings.length) {
      list.push(
        new ScatterplotLayer<Cable_Landing>({
          id: 'landings',
          data: landings,
          getPosition: (landing) => [landing.lon, landing.lat, lift],
          getRadius: 2.5,
          radiusUnits: 'pixels',
          billboard: true,
          radiusMinPixels: 2,
          getFillColor: colors.landing,
          getLineColor: colors.landingRing,
          stroked: true,
          lineWidthUnits: 'pixels',
          getLineWidth: 1,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 160],
          updateTriggers: { getPosition: lift, getFillColor: colors, getLineColor: colors },
        }),
      );
    }

    // Os focos de incêndio por cima dos cabos: o tamanho e a cor pela potência (FRP)
    if (fires.length) {
      list.push(
        new ScatterplotLayer<Fire>({
          id: 'fires',
          data: fires,
          getPosition: (fire) => [fire.lon, fire.lat, lift],
          getRadius: (fire) => Math.min(8, 1.5 + Math.sqrt(fire.frp) * 0.45),
          radiusUnits: 'pixels',
          billboard: true,
          radiusMinPixels: 1.5,
          getFillColor: (fire) => colors.fire[fireLevel(fire.frp)],
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 200],
          updateTriggers: { getPosition: lift, getFillColor: colors },
        }),
      );
    }
    if (selectedFire) {
      list.push(
        new ScatterplotLayer<Fire>({
          id: 'selected-fire',
          data: [selectedFire],
          getPosition: (fire) => [fire.lon, fire.lat, lift],
          getRadius: 9,
          radiusUnits: 'pixels',
          billboard: true,
          stroked: true,
          filled: false,
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
          getLineColor: colors.countryOutline,
          updateTriggers: { getPosition: lift },
        }),
      );
    }

    // As ameaças informáticas por cima dos incêndios: um ponto por indicador, na cor da categoria
    if (threats.length) {
      list.push(
        new ScatterplotLayer<Cyber_Threat>({
          id: 'threats',
          data: threats,
          getPosition: (threat) => [threat.lon, threat.lat, lift],
          getRadius: 4,
          radiusUnits: 'pixels',
          billboard: true,
          stroked: true,
          lineWidthUnits: 'pixels',
          getLineWidth: 1.5,
          getFillColor: (threat) => colors.threat[threat.category],
          getLineColor: colors.threatRing,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 200],
          updateTriggers: { getPosition: lift, getFillColor: colors, getLineColor: colors },
        }),
      );
    }
    // As vítimas de ransomware: um anel à volta do centro do país delas
    if (victims.length) {
      list.push(
        new ScatterplotLayer<Ransomware_Victim>({
          id: 'ransomware',
          data: victims,
          getPosition: (victim) => [...(nearCountryCenter(victim.country, victim.seed) ?? [0, 0]), lift],
          getRadius: 5,
          radiusUnits: 'pixels',
          billboard: true,
          stroked: true,
          filled: true,
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
          getFillColor: [0, 0, 0, 0],
          getLineColor: colors.ransomware,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 120],
          updateTriggers: { getPosition: lift, getLineColor: colors },
        }),
      );
    }

    // Os ataques DDoS de um país para outro (Cloudflare Radar): a grossura pela % do total
    if (attacks.length) {
      const withEnds = attacks.filter(
        (attack) =>
          attack.origin !== attack.target && COUNTRY_CENTERS.has(attack.origin) && COUNTRY_CENTERS.has(attack.target),
      );
      list.push(
        new ArcLayer<Attack_Pair>({
          id: 'ddos',
          data: withEnds,
          getSourcePosition: (attack) => COUNTRY_CENTERS.get(attack.origin)!,
          getTargetPosition: (attack) => COUNTRY_CENTERS.get(attack.target)!,
          getSourceColor: (attack) => [...colors.ddos[attack.layer].slice(0, 3), 70] as never,
          getTargetColor: (attack) => [...colors.ddos[attack.layer].slice(0, 3), 235] as never,
          getWidth: (attack) => Math.min(8, 1 + Math.sqrt(attack.value) * 1.3),
          widthUnits: 'pixels',
          greatCircle: true,
          // Baixas: no globo, as que atravessam meio mundo saíam para o espaço
          getHeight: 0.2,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 200],
          updateTriggers: { getSourceColor: colors, getTargetColor: colors },
        }),
      );
    }

    if (selectedThreat) {
      list.push(
        new ScatterplotLayer<Cyber_Threat>({
          id: 'selected-threat',
          data: [selectedThreat],
          getPosition: (threat) => [threat.lon, threat.lat, lift],
          getRadius: 8,
          radiusUnits: 'pixels',
          billboard: true,
          stroked: true,
          filled: false,
          lineWidthUnits: 'pixels',
          getLineWidth: 2,
          getLineColor: colors.countryOutline,
          updateTriggers: { getPosition: lift },
        }),
      );
    }

    if (mode === 'heat') {
      list.push(
        new HeatmapLayer<World_Event>({
          id: 'heat',
          data: events,
          getPosition: (event) => [event.lon, event.lat],
          getWeight: (event) => event.mentions,
          radiusPixels: 45,
          intensity: 1.2,
          threshold: 0.04,
          colorRange: colors.heat.map(([r, g, b]) => [r, g, b]) as never,
        }),
      );
    }

    if (mode === 'hex') {
      list.push(
        new HexagonLayer<World_Event>({
          id: 'hex',
          data: events,
          getPosition: (event) => [event.lon, event.lat],
          getColorWeight: (event) => event.mentions,
          colorAggregation: 'SUM',
          // Por quantis: com somas muito desiguais (Washington, Gaza…), a escala linear pintava tudo da primeira cor
          colorScaleType: 'quantile',
          elevationUpperPercentile: 99,
          getElevationWeight: (event) => event.mentions,
          elevationAggregation: 'SUM',
          radius: 70_000,
          coverage: 0.85,
          extruded: true,
          elevationScale: 300,
          colorRange: colors.heat.map(([r, g, b]) => [r, g, b]) as never,
          pickable: true,
          opacity: 0.9,
        }),
      );
    }

    if (mode === 'points') {
      list.push(
        new ScatterplotLayer<World_Event>({
          id: 'events',
          data: events,
          getPosition: (event) => [event.lon, event.lat, lift],
          getRadius: pointRadius,
          radiusUnits: 'pixels',
          billboard: true,
          getFillColor: (event) => [...colors.quad[event.quad].slice(0, 3), 170] as never,
          getLineColor: (event) => colors.quad[event.quad],
          stroked: true,
          lineWidthUnits: 'pixels',
          getLineWidth: 1,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 90],
          updateTriggers: { getPosition: lift, getFillColor: colors, getLineColor: colors },
        }),
      );
    }

    if (arcs) {
      const withArcs = events
        .filter(
          (event) =>
            event.from && event.to && Math.abs(event.from[0] - event.to[0]) + Math.abs(event.from[1] - event.to[1]) > 2,
        )
        .slice(0, MAX_ARCS);
      list.push(
        new ArcLayer<World_Event>({
          id: 'arcs',
          data: withArcs,
          getSourcePosition: (event) => event.from as [number, number],
          getTargetPosition: (event) => event.to as [number, number],
          getSourceColor: (event) => [...colors.quad[event.quad].slice(0, 3), 40] as never,
          getTargetColor: (event) => [...colors.quad[event.quad].slice(0, 3), 200] as never,
          getWidth: (event) => Math.min(4, 0.6 + Math.log10(1 + event.mentions)),
          widthUnits: 'pixels',
          greatCircle: true,
          getHeight: 0.4,
          pickable: true,
          updateTriggers: { getSourceColor: colors, getTargetColor: colors },
        }),
      );
    }

    // As bases por cima dos eventos: um símbolo por tipo (as estrangeiras com a borda de outra cor)
    if (bases.length) {
      const icons = new Map<string, { id: string; url: string; width: number; height: number }>();
      const iconOf = (base: Military_Base) => {
        const key = `${base.kind}:${base.foreign ? 1 : 0}`;
        let icon = icons.get(key);
        if (!icon) {
          const fill = colors.bases[base.kind];
          const url = baseSymbolUrl(base.kind, {
            fill,
            glyph: colors.baseGlyph,
            ring: base.foreign ? colors.baseForeign : fill,
          });
          // O id leva as cores: ao mudar de tema o deck.gl desenha os novos
          icon = { id: `${key}:${fill}:${colors.baseGlyph}`, url, width: 64, height: 64 };
          icons.set(key, icon);
        }
        return icon;
      };
      list.push(
        new IconLayer<Military_Base>({
          id: 'bases',
          data: bases,
          getPosition: (base) => [base.lon, base.lat, lift],
          getIcon: iconOf,
          getSize: BASE_SIZE_METERS,
          sizeUnits: 'meters',
          sizeMinPixels: 10,
          sizeMaxPixels: 24,
          pickable: true,
          autoHighlight: true,
          highlightColor: [255, 255, 255, 80],
          parameters: ON_TOP,
          updateTriggers: { getPosition: lift, getIcon: colors },
        }),
      );
    }

    if (selectedBase) {
      list.push(
        new ScatterplotLayer<Military_Base>({
          id: 'selected-base',
          data: [selectedBase],
          getPosition: (base) => [base.lon, base.lat, lift],
          getRadius: 16,
          radiusUnits: 'pixels',
          billboard: true,
          filled: false,
          stroked: true,
          getLineColor: colors.countryOutline,
          lineWidthUnits: 'pixels',
          getLineWidth: 2.5,
          parameters: ON_TOP,
          updateTriggers: { getPosition: lift },
        }),
      );
    }

    if (selectedEvent) {
      list.push(
        new ScatterplotLayer<World_Event>({
          id: 'selected',
          data: [selectedEvent],
          getPosition: (event) => [event.lon, event.lat, lift],
          getRadius: (event) => pointRadius(event) + 6,
          radiusUnits: 'pixels',
          billboard: true,
          filled: false,
          stroked: true,
          getLineColor: colors.countryOutline,
          lineWidthUnits: 'pixels',
          getLineWidth: 2.5,
          updateTriggers: { getPosition: lift },
        }),
      );
    }
    return list;
  }, [
    lift,
    events,
    mode,
    arcs,
    globe,
    colors,
    selectedCountry,
    selectedEvent,
    bases,
    selectedBase,
    cablePaths,
    selectedCable,
    landings,
    sanctioned,
    sanctions,
    countries,
    fires,
    selectedFire,
    threats,
    selectedThreat,
    victims,
    attacks,
  ]);

  // As camadas no mapa e o pulso dos mais recentes: só o raio e a opacidade dele mudam, a ~30 imagens por segundo.
  // Sem nada a pulsar, as camadas entram uma vez e o mapa não se redesenha à toa.
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    if (mode !== 'points' || !latest.length) {
      overlay.setProps({ layers });
      return;
    }
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 33) return;
      last = now;
      const phase = (now % PULSE_MS) / PULSE_MS;
      const pulse = new ScatterplotLayer<World_Event>({
        id: 'pulse',
        data: latest,
        getPosition: (event) => [event.lon, event.lat, lift],
        getRadius: pointRadius,
        radiusUnits: 'pixels',
        billboard: true,
        radiusScale: 1 + phase * 2.5,
        filled: false,
        stroked: true,
        getLineColor: (event) => colors.quad[event.quad],
        lineWidthUnits: 'pixels',
        getLineWidth: 1.5,
        opacity: 1 - phase,
        updateTriggers: { getPosition: lift, getLineColor: colors },
      });
      overlay.setProps({ layers: [...layers, pulse] });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
    // A língua refaz o mapa e o overlay (que nasce vazio): as camadas voltam a entrar nele
  }, [layers, latest, mode, colors, lift, language]);

  return (
    <>
      <div className="World_Map_Canvas" ref={containerRef} />
      {props.popup && createPortal(props.popup.content, popupNode)}
    </>
  );
};

export default World_Map_Canvas;

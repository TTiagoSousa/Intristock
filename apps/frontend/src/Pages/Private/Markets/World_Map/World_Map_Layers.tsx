import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { World_Event, World_Quad } from '../../../../Hooks/Markets/useWorldEvents';
import { WORLD_QUADS } from '../../../../Hooks/Markets/useWorldEvents';
import { localeOf } from '../../../../utils/locale';
import {
  MILITARY_BASE_KINDS,
  type Military_Base,
  type Military_Base_Kind,
} from '../../../../Hooks/Markets/useMilitaryBases';
import type { Cable_Landing, Submarine_Cable } from '../../../../Hooks/Markets/useSubmarineCables';
import { SANCTION_LEVELS } from '../../../../Hooks/Markets/useSanctions';
import { FIRE_LEVELS, type Fire } from '../../../../Hooks/Markets/useFires';
import {
  THREAT_LAYERS,
  THREAT_SOURCES,
  type Attack_Pair,
  type Cyber_Threat,
  type Ransomware_Victim,
  type Threat_Layer,
  type Threat_Source,
  type Threat_Source_Status,
} from '../../../../Hooks/Markets/useCyberThreats';
import Base_Symbol from './Base_Symbol';
import { QUAD_ROOTS } from './worldMapData';
import { useDismiss } from './useDismiss';

// O que as Camadas escolhem (fica no browser com o resto da página)
export interface World_Map_Layer_Settings {
  // As ações CAMEO escondidas (raízes '01'–'20'); vazia = todas à vista
  hiddenRoots: string[];
  // Os tipos de base escondidos; com os quatro, as bases nem se pedem
  hiddenBaseKinds: Military_Base_Kind[];
  // Os cabos submarinos e os pontos onde chegam a terra
  cables: boolean;
  landings: boolean;
  // Os países com sanções da UE e da ONU
  sanctions: boolean;
  // Os focos de incêndio das últimas 24 h
  fires: boolean;
  // As ameaças informáticas e o que delas está escondido (as categorias, as vítimas de ransomware, os ataques DDoS)
  threats: boolean;
  hiddenThreatCategories: Threat_Layer[];
}

interface World_Map_Layers_Props {
  settings: World_Map_Layer_Settings;
  // Os eventos da janela escolhida, para contar cada ação
  events: World_Event[];
  // As bases (todas, para contar cada tipo) e o estado da leitura
  bases: Military_Base[];
  basesLoading: boolean;
  basesFailed: boolean;
  // Os cabos e os pontos de chegada (para contar) e o estado da leitura
  cables: Submarine_Cable[];
  landings: Cable_Landing[];
  cablesLoading: boolean;
  cablesFailed: boolean;
  // Quantos países têm sanções e o estado da leitura
  sanctionedCount: number;
  sanctionsLoading: boolean;
  sanctionsFailed: boolean;
  // Os focos (para contar) e o estado da leitura
  fires: Fire[];
  firesLoading: boolean;
  firesFailed: boolean;
  // As ameaças (todas, para contar cada categoria), o estado de cada fonte e quantos IPs falta localizar
  threats: Cyber_Threat[];
  victims: Ransomware_Victim[];
  attacks: Attack_Pair[];
  threatSources: Record<Threat_Source, { status: Threat_Source_Status; count: number }> | null;
  threatsPending: number;
  threatsLoading: boolean;
  threatsFailed: boolean;
  onChange: (patch: Partial<World_Map_Layer_Settings>) => void;
}

// Os créditos das ameaças (as fontes de cada uma)
const THREAT_CREDITS: [string, string][] = [
  ['abuse.ch', 'https://abuse.ch/'],
  ['C2IntelFeeds', 'https://github.com/drb-ra/C2IntelFeeds'],
  ['blocklist.de', 'https://www.blocklist.de/'],
  ['OpenPhish', 'https://openphish.com/'],
  ['ransomware.live', 'https://www.ransomware.live/'],
  ['Cloudflare Radar', 'https://radar.cloudflare.com/'],
  ['AlienVault OTX', 'https://otx.alienvault.com/'],
];

type Section_Id = 'events' | 'bases' | 'cables' | 'sanctions' | 'fires' | 'threats';
type Check_State = 'all' | 'some' | 'none';

// As secções abertas ficam no browser (são do ecrã, não de cada separador)
const OPEN_KEY = 'intristock-world-map-layers-open';
const readOpen = (): Section_Id[] => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(OPEN_KEY) ?? '[]');
    return Array.isArray(value) ? (value.filter((item) => typeof item === 'string') as Section_Id[]) : [];
  } catch {
    return [];
  }
};

// A pesquisa não conta maiúsculas nem acentos («acao» encontra «Ação»)
const normalize = (value: string) =>
  value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

// Uma caixa com os três estados (o do meio, «algumas»)
const Tri_Check = ({ state, label, onChange }: { state: Check_State; label: string; onChange: () => void }) => (
  <input
    type="checkbox"
    aria-label={label}
    checked={state === 'all'}
    ref={(input) => {
      if (input) input.indeterminate = state === 'some';
    }}
    onChange={onChange}
  />
);

const Chevron = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d="m6 4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

// O cabeçalho de uma secção: a caixa liga ou desliga tudo, o resto abre e fecha
const Layer_Section = (props: {
  id: Section_Id;
  title: string;
  icon?: ReactNode;
  count: string;
  state: Check_State;
  open: boolean;
  onToggle: () => void;
  onOpen: () => void;
  children: ReactNode;
}) => (
  <section className={`World_Map_Layers_Block ${props.open ? 'Open' : ''}`}>
    <div className="World_Map_Layers_Block_Head">
      <Tri_Check state={props.state} label={props.title} onChange={props.onToggle} />
      <button
        type="button"
        className="World_Map_Layers_Block_Toggle"
        aria-expanded={props.open}
        aria-controls={`world-map-layers-${props.id}`}
        onClick={props.onOpen}
      >
        {props.icon}
        <span className="World_Map_Check_Label">{props.title}</span>
        {/* Desligada, a camada nem se pede: o «0» enganava */}
        <span className="World_Map_Check_Count">
          {props.state === 'none' && props.count === '0' ? '' : props.count}
        </span>
        <Chevron />
      </button>
    </div>
    {props.open && (
      <div className="World_Map_Layers_Block_Body" id={`world-map-layers-${props.id}`}>
        {props.children}
      </div>
    )}
  </section>
);

/** O botão «Camadas» em baixo, à esquerda: que ações, que bases, que cabos… aparecem no mapa, com uma pesquisa. */
const World_Map_Layers = (props: World_Map_Layers_Props) => {
  const {
    settings,
    events,
    bases,
    basesLoading,
    basesFailed,
    cables,
    landings,
    cablesLoading,
    cablesFailed,
    onChange,
    sanctionedCount,
    sanctionsLoading,
    sanctionsFailed,
    fires,
    firesLoading,
    firesFailed,
    threats,
    victims,
    attacks,
    threatSources,
    threatsPending,
    threatsLoading,
    threatsFailed,
  } = props;
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [openSections, setOpenSections] = useState<Section_Id[]>(readOpen);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const number = new Intl.NumberFormat(localeOf(i18n.language));
  const hidden = new Set(settings.hiddenRoots);

  useEffect(() => {
    localStorage.setItem(OPEN_KEY, JSON.stringify(openSections));
  }, [openSections]);

  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const event of events) result.set(event.root, (result.get(event.root) ?? 0) + 1);
    return result;
  }, [events]);

  const baseCounts = useMemo(() => {
    const result = new Map<Military_Base_Kind, number>();
    for (const base of bases) result.set(base.kind, (result.get(base.kind) ?? 0) + 1);
    return result;
  }, [bases]);
  const hiddenBases = new Set(settings.hiddenBaseKinds);
  const basesState: Check_State =
    hiddenBases.size === 0 ? 'all' : hiddenBases.size === MILITARY_BASE_KINDS.length ? 'none' : 'some';
  const setBaseKinds = (kinds: readonly Military_Base_Kind[], visible: boolean) => {
    const next = new Set(settings.hiddenBaseKinds);
    for (const kind of kinds) {
      if (visible) next.delete(kind);
      else next.add(kind);
    }
    onChange({ hiddenBaseKinds: MILITARY_BASE_KINDS.filter((kind) => next.has(kind)) });
  };
  const hiddenTotal =
    settings.hiddenRoots.length +
    settings.hiddenBaseKinds.length +
    (settings.cables ? 0 : 1) +
    (settings.landings ? 0 : 1) +
    (settings.sanctions ? 0 : 1) +
    (settings.fires ? 0 : 1) +
    (settings.threats ? 0 : 1) +
    settings.hiddenThreatCategories.length;
  const threatCounts = useMemo(() => {
    const result = new Map<Threat_Layer, number>();
    for (const threat of threats) result.set(threat.category, (result.get(threat.category) ?? 0) + 1);
    result.set('ransomware', victims.length);
    result.set('ddos', attacks.length);
    return result;
  }, [threats, victims, attacks]);
  const threatTotal = threats.length + victims.length + attacks.length;
  const hiddenThreats = new Set(settings.hiddenThreatCategories);
  const threatsState: Check_State = !settings.threats
    ? 'none'
    : hiddenThreats.size === 0
      ? 'all'
      : hiddenThreats.size === THREAT_LAYERS.length
        ? 'none'
        : 'some';
  const toggleThreatCategory = (layer: Threat_Layer) => {
    const next = new Set(hiddenThreats);
    if (next.has(layer)) next.delete(layer);
    else next.add(layer);
    // Ligar uma categoria com o grupo desligado liga o grupo só com ela
    if (!settings.threats)
      onChange({ threats: true, hiddenThreatCategories: THREAT_LAYERS.filter((item) => item !== layer) });
    else onChange({ hiddenThreatCategories: THREAT_LAYERS.filter((item) => next.has(item)) });
  };
  const statusOf = (loading: boolean, failed: boolean) =>
    loading ? t('worldMap.basesLoading') : failed ? t('worldMap.basesFailed') : null;
  const threatsStatus = statusOf(threatsLoading, threatsFailed);
  const firesStatus = statusOf(firesLoading, firesFailed);
  const sanctionsStatus = statusOf(sanctionsLoading, sanctionsFailed);
  const cablesStatus = statusOf(cablesLoading, cablesFailed);
  const basesStatus = statusOf(basesLoading, basesFailed);
  const cablesState: Check_State =
    settings.cables && settings.landings ? 'all' : settings.cables || settings.landings ? 'some' : 'none';

  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, rootRef, close);

  // A pesquisa abre com o painel
  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const setRoots = (roots: string[], visible: boolean) => {
    const next = new Set(settings.hiddenRoots);
    for (const root of roots) {
      if (visible) next.delete(root);
      else next.add(root);
    }
    onChange({ hiddenRoots: [...next].sort() });
  };
  const allRoots = WORLD_QUADS.flatMap((quad) => QUAD_ROOTS[quad]);
  const eventsState: Check_State = !hidden.size ? 'all' : hidden.size >= allRoots.length ? 'none' : 'some';

  const quadState = (quad: World_Quad): Check_State => {
    const shown = QUAD_ROOTS[quad].filter((root) => !hidden.has(root)).length;
    return shown === QUAD_ROOTS[quad].length ? 'all' : shown === 0 ? 'none' : 'some';
  };

  const quadCount = (quad: World_Quad) => QUAD_ROOTS[quad].reduce((sum, root) => sum + (counts.get(root) ?? 0), 0);

  // A pesquisa: uma secção cujo nome bate mostra-se toda; senão só as linhas que batem
  const needle = normalize(query);
  const searching = needle.length > 0;
  const hits = (text: string) => !searching || normalize(text).includes(needle);
  const sectionRows = (title: string, rows: string[]) =>
    hits(title) ? rows : rows.filter((row) => normalize(row).includes(needle));
  const isOpen = (id: Section_Id) => searching || openSections.includes(id);
  const toggleOpen = (id: Section_Id) =>
    setOpenSections((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));

  // O que cada secção mostra com a pesquisa de agora
  const eventsTitle = t('worldMap.layersEvents');
  const eventsTitleHit = hits(eventsTitle);
  const quadRoots = (quad: World_Quad) =>
    eventsTitleHit || hits(t(`worldMap.quad_${quad}`))
      ? QUAD_ROOTS[quad]
      : QUAD_ROOTS[quad].filter((root) => hits(t(`worldMap.root_${root}`)));
  const visibleQuads = WORLD_QUADS.filter((quad) => quadRoots(quad).length > 0);
  const baseRows = sectionRows(t('worldMap.layersBases'), [
    t('worldMap.layersBasesAll'),
    ...MILITARY_BASE_KINDS.map((kind) => t(`worldMap.baseLayer_${kind}`)),
  ]);
  const cableRows = sectionRows(t('worldMap.layersCables'), [t('worldMap.cablesLines'), t('worldMap.cablesLandings')]);
  const sanctionRows = sectionRows(t('worldMap.layersSanctions'), [
    t('worldMap.sanctionsCountries'),
    ...SANCTION_LEVELS.map((level) => t(`worldMap.sanctionLevel_${level}`)),
  ]);
  const fireRows = sectionRows(t('worldMap.layersFires'), [
    t('worldMap.firesHotspots'),
    ...FIRE_LEVELS.map((level) => t(`worldMap.fireLegend_${level}`)),
  ]);
  const threatRows = sectionRows(t('worldMap.layersThreats'), [
    ...THREAT_LAYERS.map((layer) => t(`worldMap.threatLayer_${layer}`)),
    ...THREAT_SOURCES.map((source) => t(`worldMap.threatSource_${source}`)),
  ]);
  const showRow = (rows: string[], label: string) => rows.includes(label);
  const nothing =
    searching &&
    !visibleQuads.length &&
    !baseRows.length &&
    !cableRows.length &&
    !sanctionRows.length &&
    !fireRows.length &&
    !threatRows.length;

  return (
    <div className="World_Map_Layers" ref={rootRef}>
      {open && (
        <div className="World_Map_Layers_Menu" role="dialog" aria-label={t('worldMap.layers')}>
          <div className="World_Map_Layers_Head">
            <span className="World_Map_Layers_Title">{t('worldMap.layers')}</span>
            <button
              type="button"
              className="World_Map_Link_Button"
              disabled={!hiddenTotal}
              onClick={() =>
                onChange({
                  hiddenRoots: [],
                  hiddenBaseKinds: [],
                  cables: true,
                  landings: true,
                  sanctions: true,
                  fires: true,
                  threats: true,
                  hiddenThreatCategories: [],
                })
              }
            >
              {t('worldMap.showAll')}
            </button>
          </div>

          <div className="World_Map_Layers_Search">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input
              ref={searchRef}
              type="search"
              value={query}
              placeholder={t('worldMap.layersSearch')}
              aria-label={t('worldMap.layersSearch')}
              onChange={(change) => setQuery(change.target.value)}
              onKeyDown={(key) => {
                // O Esc limpa primeiro a pesquisa; só com ela vazia fecha o painel
                if (key.key === 'Escape' && query) {
                  key.stopPropagation();
                  key.nativeEvent.stopImmediatePropagation();
                  setQuery('');
                }
              }}
            />
          </div>

          <div className="World_Map_Layers_Body">
            {nothing && (
              <p className="World_Map_Layers_Empty">{t('worldMap.layersNoMatch', { query: query.trim() })}</p>
            )}

            {visibleQuads.length > 0 && (
              <Layer_Section
                id="events"
                title={eventsTitle}
                count={number.format(events.length)}
                state={eventsState}
                open={isOpen('events')}
                onToggle={() => setRoots(allRoots, eventsState !== 'all')}
                onOpen={() => toggleOpen('events')}
              >
                {visibleQuads.map((quad) => {
                  const state = quadState(quad);
                  return (
                    <div key={quad} className={`World_Map_Layers_Group Quad_${quad}`}>
                      <label className="World_Map_Check World_Map_Check_Group">
                        <Tri_Check
                          state={state}
                          label={t(`worldMap.quad_${quad}`)}
                          onChange={() => setRoots(QUAD_ROOTS[quad], state !== 'all')}
                        />
                        <span className="World_Map_Row_Dot" aria-hidden="true" />
                        <span className="World_Map_Check_Label">{t(`worldMap.quad_${quad}`)}</span>
                        <span className="World_Map_Check_Count">{number.format(quadCount(quad))}</span>
                      </label>
                      {quadRoots(quad).map((root) => (
                        <label key={root} className="World_Map_Check World_Map_Check_Root">
                          <input
                            type="checkbox"
                            checked={!hidden.has(root)}
                            onChange={(change) => setRoots([root], change.target.checked)}
                          />
                          <span className="World_Map_Check_Label">{t(`worldMap.root_${root}`)}</span>
                          <span className="World_Map_Check_Count">{number.format(counts.get(root) ?? 0)}</span>
                        </label>
                      ))}
                    </div>
                  );
                })}
              </Layer_Section>
            )}

            {baseRows.length > 0 && (
              <Layer_Section
                id="bases"
                title={t('worldMap.layersBases')}
                count={basesStatus ?? number.format(bases.length)}
                state={basesState}
                open={isOpen('bases')}
                onToggle={() => setBaseKinds(MILITARY_BASE_KINDS, basesState !== 'all')}
                onOpen={() => toggleOpen('bases')}
              >
                {MILITARY_BASE_KINDS.filter((kind) => showRow(baseRows, t(`worldMap.baseLayer_${kind}`))).map(
                  (kind) => (
                    <label key={kind} className="World_Map_Check">
                      <input
                        type="checkbox"
                        checked={!hiddenBases.has(kind)}
                        onChange={(change) => setBaseKinds([kind], change.target.checked)}
                      />
                      <Base_Symbol kind={kind} />
                      <span className="World_Map_Check_Label">{t(`worldMap.baseLayer_${kind}`)}</span>
                      {bases.length > 0 && (
                        <span className="World_Map_Check_Count">{number.format(baseCounts.get(kind) ?? 0)}</span>
                      )}
                    </label>
                  ),
                )}
                <span className="World_Map_Check World_Map_Check_Note">
                  <Base_Symbol kind="other" foreign />
                  <span className="World_Map_Check_Label">{t('worldMap.baseForeignLegend')}</span>
                </span>
              </Layer_Section>
            )}

            {cableRows.length > 0 && (
              <Layer_Section
                id="cables"
                title={t('worldMap.layersCables')}
                count={cablesStatus ?? number.format(cables.length)}
                state={cablesState}
                open={isOpen('cables')}
                onToggle={() => {
                  const visible = cablesState !== 'all';
                  onChange({ cables: visible, landings: visible });
                }}
                onOpen={() => toggleOpen('cables')}
              >
                {showRow(cableRows, t('worldMap.cablesLines')) && (
                  <label className="World_Map_Check">
                    <input
                      type="checkbox"
                      checked={settings.cables}
                      onChange={() => onChange({ cables: !settings.cables })}
                    />
                    <span className="World_Map_Cable_Swatch World_Map_Cable_Swatch_Legend" aria-hidden="true" />
                    <span className="World_Map_Check_Label">{t('worldMap.cablesLines')}</span>
                    <span className="World_Map_Check_Count">{cablesStatus ?? number.format(cables.length)}</span>
                  </label>
                )}
                {showRow(cableRows, t('worldMap.cablesLandings')) && (
                  <label className="World_Map_Check">
                    <input
                      type="checkbox"
                      checked={settings.landings}
                      onChange={() => onChange({ landings: !settings.landings })}
                    />
                    <span className="World_Map_Landing_Dot" aria-hidden="true" />
                    <span className="World_Map_Check_Label">{t('worldMap.cablesLandings')}</span>
                    <span className="World_Map_Check_Count">{cablesStatus ?? number.format(landings.length)}</span>
                  </label>
                )}
              </Layer_Section>
            )}

            {sanctionRows.length > 0 && (
              <Layer_Section
                id="sanctions"
                title={t('worldMap.layersSanctions')}
                count={sanctionsStatus ?? number.format(sanctionedCount)}
                state={settings.sanctions ? 'all' : 'none'}
                open={isOpen('sanctions')}
                onToggle={() => onChange({ sanctions: !settings.sanctions })}
                onOpen={() => toggleOpen('sanctions')}
              >
                <p className="World_Map_Layers_Note">{t('worldMap.sanctionsCountries')}</p>
                <div className="World_Map_Sanction_Legend">
                  {SANCTION_LEVELS.map((level) => (
                    <span key={level}>
                      <span className={`World_Map_Sanction_Swatch Level_${level}`} aria-hidden="true" />
                      {t(`worldMap.sanctionLevel_${level}`)}
                    </span>
                  ))}
                </div>
              </Layer_Section>
            )}

            {fireRows.length > 0 && (
              <Layer_Section
                id="fires"
                title={t('worldMap.layersFires')}
                count={firesStatus ?? number.format(fires.length)}
                state={settings.fires ? 'all' : 'none'}
                open={isOpen('fires')}
                onToggle={() => onChange({ fires: !settings.fires })}
                onOpen={() => toggleOpen('fires')}
              >
                <p className="World_Map_Layers_Note">{t('worldMap.firesHotspots')}</p>
                <div className="World_Map_Sanction_Legend">
                  {FIRE_LEVELS.map((level) => (
                    <span key={level}>
                      <span className={`World_Map_Fire_Dot Level_${level}`} aria-hidden="true" />
                      {t(`worldMap.fireLegend_${level}`)}
                    </span>
                  ))}
                </div>
              </Layer_Section>
            )}

            {threatRows.length > 0 && (
              <Layer_Section
                id="threats"
                title={t('worldMap.layersThreats')}
                count={threatsStatus ?? number.format(threatTotal)}
                state={threatsState}
                open={isOpen('threats')}
                onToggle={() =>
                  onChange(threatsState === 'all' ? { threats: false } : { threats: true, hiddenThreatCategories: [] })
                }
                onOpen={() => toggleOpen('threats')}
              >
                {THREAT_LAYERS.filter((layer) => showRow(threatRows, t(`worldMap.threatLayer_${layer}`))).map(
                  (layer) => (
                    <label key={layer} className="World_Map_Check">
                      <input
                        type="checkbox"
                        checked={settings.threats && !hiddenThreats.has(layer)}
                        onChange={() => toggleThreatCategory(layer)}
                      />
                      <span className={`World_Map_Threat_Dot Category_${layer}`} aria-hidden="true" />
                      <span className="World_Map_Check_Label">{t(`worldMap.threatLayer_${layer}`)}</span>
                      <span className="World_Map_Check_Count">{number.format(threatCounts.get(layer) ?? 0)}</span>
                    </label>
                  ),
                )}
                {threatSources && (
                  <ul className="World_Map_Threat_Sources">
                    {THREAT_SOURCES.filter((source) => showRow(threatRows, t(`worldMap.threatSource_${source}`))).map(
                      (source) => {
                        const state = threatSources[source];
                        return (
                          <li key={source} className={`Status_${state.status}`}>
                            <span>{t(`worldMap.threatSource_${source}`)}</span>
                            <span>
                              {state.status === 'ok'
                                ? number.format(state.count)
                                : t(`worldMap.threatSourceStatus_${state.status}`)}
                            </span>
                          </li>
                        );
                      },
                    )}
                    {!searching && THREAT_SOURCES.some((source) => threatSources[source].status === 'unconfigured') && (
                      <li className="World_Map_Threat_Hint">{t('worldMap.threatsKeyHint')}</li>
                    )}
                    {!searching && threatsPending > 0 && (
                      <li className="Status_loading">
                        <span>{t('worldMap.threatsLocating', { count: threatsPending })}</span>
                      </li>
                    )}
                  </ul>
                )}
              </Layer_Section>
            )}
          </div>

          <details className="World_Map_Layers_Sources">
            <summary>{t('worldMap.layersSources')}</summary>
            <p className="World_Map_Credit">
              {t('worldMap.credit')}{' '}
              <a href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer">
                GDELT Project
              </a>
              {t('worldMap.creditBases')}{' '}
              <a href="https://www.wikidata.org/" target="_blank" rel="noopener noreferrer">
                Wikidata
              </a>
              {t('worldMap.creditCables')}{' '}
              <a href="https://www.submarinecablemap.com/" target="_blank" rel="noopener noreferrer">
                TeleGeography
              </a>
              {t('worldMap.creditSanctions')}{' '}
              <a href="https://www.sanctionsmap.eu/" target="_blank" rel="noopener noreferrer">
                EU Sanctions Map
              </a>
              {t('worldMap.creditFires')}{' '}
              <a href="https://firms.modaps.eosdis.nasa.gov/" target="_blank" rel="noopener noreferrer">
                NASA FIRMS
              </a>{' '}
              {t('worldMap.creditThreats')}{' '}
              {THREAT_CREDITS.map(([name, url], at) => (
                <span key={name}>
                  {at > 0 && ', '}
                  <a href={url} target="_blank" rel="noopener noreferrer">
                    {name}
                  </a>
                </span>
              ))}{' '}
              {t('worldMap.creditThreatsGeo')}{' '}
              <a href="https://ip-api.com/" target="_blank" rel="noopener noreferrer">
                ip-api.com
              </a>
            </p>
          </details>
        </div>
      )}

      <button
        type="button"
        className={`World_Map_Toggle ${open ? 'Active' : ''}`}
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path
            d="M8 2 1.5 5.5 8 9l6.5-3.5L8 2Zm-6.5 6L8 11.5 14.5 8M1.5 10.5 8 14l6.5-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
        {t('worldMap.layers')}
        {hiddenTotal > 0 && (
          <span className="World_Map_Check_Count">{t('worldMap.hiddenCount', { count: hiddenTotal })}</span>
        )}
      </button>
    </div>
  );
};

export default World_Map_Layers;

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { World_Event, World_Event_Hours } from '../../../../Hooks/Markets/useWorldEvents';
import { WORLD_QUADS } from '../../../../Hooks/Markets/useWorldEvents';
import { localeOf } from '../../../../utils/locale';
import { MILITARY_BASE_KINDS, type Military_Base } from '../../../../Hooks/Markets/useMilitaryBases';
import type { Country_Sanctions } from '../../../../Hooks/Markets/useSanctions';
import Base_Symbol from './Base_Symbol';
import World_Map_Cyber_Section, { type Country_Cyber } from './World_Map_Cyber_Section';
import type { Attack_Pair, Cyber_Threat, Ransomware_Victim } from '../../../../Hooks/Markets/useCyberThreats';
import { topPlaces, type Country_Feature } from './worldMapData';

interface World_Map_Panel_Props {
  // A janela escolhida (para o texto) e os eventos do país escolhido, com os filtros das Camadas
  hours: World_Event_Hours;
  country: Country_Feature | null;
  countryEvents: World_Event[];
  // As bases do país (com os tipos à vista nas Camadas)
  countryBases: Military_Base[];
  // As sanções da UE e da ONU sobre o país (nulo sem nenhuma ou com a camada escondida)
  countrySanctions: Country_Sanctions | null;
  onEvent: (event: World_Event) => void;
  onBase: (base: Military_Base) => void;
  // As ameaças informáticas do país (com as camadas à vista)
  countryCyber: Country_Cyber;
  onThreat: (threat: Cyber_Threat) => void;
  onVictim: (victim: Ransomware_Victim) => void;
  onAttack: (attack: Attack_Pair) => void;
  onClose: () => void;
}

// Quantos se listam de cada vez (os de mais menções primeiro) e quantas bases antes do «Mostrar mais»
const PAGE_SIZE = 50;
const BASES_PAGE_SIZE = 10;

/** A barra da direita, só com um país escolhido: as sanções, as bases e os eventos dele (um ponto abre-se no popup do mapa). */
const World_Map_Panel = (props: World_Map_Panel_Props) => {
  const { hours, country, countryEvents, countryBases, countrySanctions, onEvent, onBase, onClose } = props;
  const { countryCyber, onThreat, onVictim, onAttack } = props;
  const { t, i18n } = useTranslation();
  // Quantos se mostram da lista do país (volta ao início ao mudar de país)
  const [shown, setShown] = useState({ key: '', size: PAGE_SIZE });
  const listKey = `${country?.properties.name ?? ''}:${hours}`;
  const size = shown.key === listKey ? shown.size : PAGE_SIZE;
  const [basesShown, setBasesShown] = useState({ key: '', size: BASES_PAGE_SIZE });
  const basesKey = country?.properties.name ?? '';
  const basesSize = basesShown.key === basesKey ? basesShown.size : BASES_PAGE_SIZE;
  const locale = localeOf(i18n.language);
  const number = new Intl.NumberFormat(locale);
  const time = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });

  const actors = (item: World_Event) => [item.actor1, item.actor2].filter(Boolean).join(' → ');

  const row = (item: World_Event) => (
    <li key={item.id}>
      <button type="button" className={`World_Map_Row Quad_${item.quad}`} onClick={() => onEvent(item)}>
        <span className="World_Map_Row_Dot" aria-hidden="true" />
        <span className="World_Map_Row_Body">
          <span className="World_Map_Row_Title">{t(`worldMap.root_${item.root}`)}</span>
          {actors(item) && <span className="World_Map_Row_Actors">{actors(item)}</span>}
          <span className="World_Map_Row_Meta">
            {item.place} · {time.format(item.t)}
          </span>
        </span>
        <span className="World_Map_Row_Count">{number.format(item.mentions)}</span>
      </button>
    </li>
  );

  const quadCounts = (list: World_Event[]) => (
    <div className="World_Map_Quads">
      {WORLD_QUADS.map((quad) => (
        <div key={quad} className={`World_Map_Quad Quad_${quad}`}>
          <span className="World_Map_Quad_Label">
            <span className="World_Map_Row_Dot" aria-hidden="true" />
            {t(`worldMap.quad_${quad}`)}
          </span>
          <span className="World_Map_Quad_Value">
            {number.format(list.filter((item) => item.quad === quad).length)}
          </span>
        </div>
      ))}
    </div>
  );

  if (country) {
    const sorted = [...countryEvents].sort((a, b) => b.mentions - a.mentions);
    return (
      <aside className="World_Map_Panel">
        <header className="World_Map_Panel_Head">
          <div>
            <span className="World_Map_Kicker">{t('worldMap.country')}</span>
            <h2 className="World_Map_Panel_Title">{country.properties.name}</h2>
          </div>
          <button type="button" className="World_Map_Close" onClick={onClose} aria-label={t('common.close')}>
            ×
          </button>
        </header>
        <p className="World_Map_Lead">{t('worldMap.countryCount', { count: countryEvents.length, hours })}</p>
        {quadCounts(countryEvents)}
        {countrySanctions && (
          <>
            <h3 className="World_Map_Section">
              {t('worldMap.layersSanctions')} ({number.format(countrySanctions.regimes.length)})
            </h3>
            <p className="World_Map_Sanction_Level">
              <span className={`World_Map_Sanction_Swatch Level_${countrySanctions.level}`} aria-hidden="true" />
              {t(`worldMap.sanctionLevel_${countrySanctions.level}`)}
            </p>
            <ul className="World_Map_Sanctions">
              {countrySanctions.regimes.map((regime) => (
                <li key={regime.id}>
                  <span className="World_Map_Sanction_By">
                    {regime.by.map((who) => t(`worldMap.sanctionBy_${who}`)).join(' + ')}
                  </span>
                  <span className="World_Map_Row_Title">{regime.title}</span>
                  <span className="World_Map_Row_Meta">
                    {regime.categories.map((category) => t(`worldMap.sanctionCategory_${category}`)).join(', ')}
                  </span>
                  <span className="World_Map_Row_Meta">
                    {regime.expiresAt
                      ? t('worldMap.sanctionUntil', { date: date.format(regime.expiresAt) })
                      : t('worldMap.sanctionNoEnd')}
                    {' · '}
                    <a className="World_Map_Source" href={regime.url} target="_blank" rel="noopener noreferrer">
                      {t('worldMap.sanctionOpen')}
                    </a>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        {countryBases.length > 0 && (
          <>
            <h3 className="World_Map_Section">
              {t('worldMap.layersBases')} ({number.format(countryBases.length)})
            </h3>
            <div className="World_Map_Base_Kinds">
              {MILITARY_BASE_KINDS.map((kind) => {
                const count = countryBases.filter((item) => item.kind === kind).length;
                return count ? (
                  <span key={kind}>
                    <Base_Symbol kind={kind} />
                    {t(`worldMap.baseLayer_${kind}`)} {number.format(count)}
                  </span>
                ) : null;
              })}
            </div>
            <ul className="World_Map_List">
              {countryBases.slice(0, basesSize).map((item) => (
                <li key={item.id}>
                  <button type="button" className="World_Map_Row" onClick={() => onBase(item)}>
                    <Base_Symbol kind={item.kind} foreign={item.foreign} />
                    <span className="World_Map_Row_Body">
                      <span className="World_Map_Row_Title">{item.name}</span>
                      <span className="World_Map_Row_Meta">
                        {t(`worldMap.baseKind_${item.kind}`)}
                        {item.operator ? ` · ${item.operator}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {countryBases.length > basesSize && (
              <button
                type="button"
                className="World_Map_More"
                onClick={() => setBasesShown({ key: basesKey, size: basesSize + BASES_PAGE_SIZE * 2 })}
              >
                {t('worldMap.showMore', {
                  count: Math.min(BASES_PAGE_SIZE * 2, countryBases.length - basesSize),
                  total: countryBases.length - basesSize,
                })}
              </button>
            )}
          </>
        )}
        {country.id !== undefined && (
          <World_Map_Cyber_Section
            countryId={String(country.id)}
            cyber={countryCyber}
            onThreat={onThreat}
            onVictim={onVictim}
            onAttack={onAttack}
          />
        )}
        {countryEvents.length > 0 && (
          <>
            <h3 className="World_Map_Section">{t('worldMap.topPlaces')}</h3>
            <ul className="World_Map_Places">
              {topPlaces(countryEvents).map(([place, count]) => (
                <li key={place}>
                  <span>{place}</span>
                  <span className="World_Map_Row_Count">{number.format(count)}</span>
                </li>
              ))}
            </ul>
            <h3 className="World_Map_Section">{t('worldMap.events')}</h3>
            <ul className="World_Map_List">{sorted.slice(0, size).map(row)}</ul>
            {sorted.length > size && (
              <button
                type="button"
                className="World_Map_More"
                onClick={() => setShown({ key: listKey, size: size + PAGE_SIZE })}
              >
                {t('worldMap.showMore', {
                  count: Math.min(PAGE_SIZE, sorted.length - size),
                  total: sorted.length - size,
                })}
              </button>
            )}
          </>
        )}
      </aside>
    );
  }

  return null;
};

export default World_Map_Panel;

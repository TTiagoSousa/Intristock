import { useTranslation } from 'react-i18next';
import type { World_Event } from '../../../../Hooks/Markets/useWorldEvents';
import type { Military_Base } from '../../../../Hooks/Markets/useMilitaryBases';
import { fireLevel, type Fire } from '../../../../Hooks/Markets/useFires';
import type { Attack_Pair, Cyber_Threat, Ransomware_Victim } from '../../../../Hooks/Markets/useCyberThreats';
import {
  useSubmarineCableDetail,
  type Cable_Landing,
  type Submarine_Cable,
} from '../../../../Hooks/Markets/useSubmarineCables';
import { localeOf } from '../../../../utils/locale';
import Base_Symbol from './Base_Symbol';
import { countryName, sourceDomain, threatLabel } from './worldMapData';

/** O popup de um evento do GDELT, ao clicar num ponto ou numa linha da lista do país. */
export const Event_Card = ({ event }: { event: World_Event }) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const number = new Intl.NumberFormat(locale);
  const time = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const actors = [event.actor1, event.actor2].filter(Boolean).join(' → ');
  return (
    <div className="World_Map_Card">
      <span className={`World_Map_Kicker Quad_${event.quad}`}>
        <span className="World_Map_Row_Dot" aria-hidden="true" />
        {t(`worldMap.quad_${event.quad}`)}
      </span>
      <h2 className="World_Map_Card_Title">{t(`worldMap.root_${event.root}`)}</h2>
      <dl className="World_Map_Facts">
        {actors && (
          <>
            <dt>{t('worldMap.actors')}</dt>
            <dd>{actors}</dd>
          </>
        )}
        <dt>{t('worldMap.place')}</dt>
        <dd>{event.place}</dd>
        <dt>{t('worldMap.seenAt')}</dt>
        <dd>{time.format(event.t)}</dd>
        <dt>{t('worldMap.mentions')}</dt>
        <dd>{number.format(event.mentions)}</dd>
        <dt>{t('worldMap.goldstein')}</dt>
        <dd>{event.goldstein.toLocaleString(locale)}</dd>
        <dt>{t('worldMap.tone')}</dt>
        <dd>{event.tone.toLocaleString(locale)}</dd>
        <dt>{t('worldMap.cameo')}</dt>
        <dd>{event.code}</dd>
      </dl>
      <a className="World_Map_Source" href={event.url} target="_blank" rel="noopener noreferrer">
        {t('worldMap.openSource', { domain: sourceDomain(event.url) })}
      </a>
    </div>
  );
};

/** O popup de uma base militar. */
export const Base_Card = ({ base }: { base: Military_Base }) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <Base_Symbol kind={base.kind} foreign={base.foreign} />
        {t(`worldMap.baseKind_${base.kind}`)}
      </span>
      <h2 className="World_Map_Card_Title">{base.name}</h2>
      <dl className="World_Map_Facts">
        {base.country && (
          <>
            <dt>{t('worldMap.country')}</dt>
            <dd>{base.country}</dd>
          </>
        )}
        {base.operator && (
          <>
            <dt>{t('worldMap.baseOperator')}</dt>
            <dd>
              {base.operator}
              {base.foreign && <span className="World_Map_Foreign">{t('worldMap.baseForeign')}</span>}
            </dd>
          </>
        )}
        <dt>{t('worldMap.coordinates')}</dt>
        <dd>
          {base.lat.toLocaleString(locale)}, {base.lon.toLocaleString(locale)}
        </dd>
      </dl>
      <div className="World_Map_Card_Links">
        {base.article && (
          <a className="World_Map_Source" href={base.article} target="_blank" rel="noopener noreferrer">
            {t('worldMap.openWikipedia')}
          </a>
        )}
        <a
          className="World_Map_Source"
          href={`https://www.wikidata.org/wiki/Q${base.id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('worldMap.openWikidata')}
        </a>
      </div>
    </div>
  );
};

// Quantos pontos de chegada se escrevem antes do «e mais N»
const MAX_LANDINGS = 6;

// O traço na cor do cabo (a da TeleGeography, que é a da linha no mapa)
const Cable_Swatch = ({ cable }: { cable: Submarine_Cable }) => (
  <span className="World_Map_Cable_Swatch" style={{ backgroundColor: `rgb(${cable.color.join(',')})` }} />
);

/** O popup de um cabo submarino: a ficha pede-se à TeleGeography (pelo backend) quando abre. */
export const Cable_Card = ({ cable }: { cable: Submarine_Cable }) => {
  const { t } = useTranslation();
  const { detail, failed } = useSubmarineCableDetail(cable.id);
  const countries = detail ? [...new Set(detail.landingPoints.map((point) => point.country).filter(Boolean))] : [];
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <Cable_Swatch cable={cable} />
        {t('worldMap.cableKicker')}
      </span>
      <h2 className="World_Map_Card_Title">{cable.name}</h2>
      {!detail ? (
        <p className="World_Map_Card_Note">{failed ? t('worldMap.cableFailed') : t('worldMap.cableLoading')}</p>
      ) : (
        <dl className="World_Map_Facts">
          {detail.length && (
            <>
              <dt>{t('worldMap.cableLength')}</dt>
              <dd>{detail.length}</dd>
            </>
          )}
          {detail.rfsYear && (
            <>
              <dt>{detail.planned ? t('worldMap.cablePlanned') : t('worldMap.cableRfs')}</dt>
              <dd>{detail.rfsYear}</dd>
            </>
          )}
          {detail.owners && (
            <>
              <dt>{t('worldMap.cableOwners')}</dt>
              <dd>{detail.owners}</dd>
            </>
          )}
          {detail.suppliers && (
            <>
              <dt>{t('worldMap.cableSuppliers')}</dt>
              <dd>{detail.suppliers}</dd>
            </>
          )}
          {detail.landingPoints.length > 0 && (
            <>
              <dt>{t('worldMap.cableLandings')}</dt>
              <dd>
                {t('worldMap.cableLandingsCount', {
                  count: detail.landingPoints.length,
                  countries: countries.length,
                })}
                <span className="World_Map_Card_List">
                  {detail.landingPoints
                    .slice(0, MAX_LANDINGS)
                    .map((point) => point.name)
                    .join('; ')}
                  {detail.landingPoints.length > MAX_LANDINGS &&
                    ` ${t('worldMap.andMore', { count: detail.landingPoints.length - MAX_LANDINGS })}`}
                </span>
              </dd>
            </>
          )}
        </dl>
      )}
      <div className="World_Map_Card_Links">
        {detail?.url && (
          <a className="World_Map_Source" href={detail.url} target="_blank" rel="noopener noreferrer">
            {t('worldMap.openCableSite')}
          </a>
        )}
        <a
          className="World_Map_Source"
          href={`https://www.submarinecablemap.com/submarine-cable/${encodeURIComponent(cable.id)}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('worldMap.openCableMap')}
        </a>
      </div>
    </div>
  );
};

/** O popup de um ponto de chegada: os cabos que lá chegam (cada um abre o dele). */
export const Landing_Card = (props: {
  landing: Cable_Landing;
  cables: Submarine_Cable[];
  onCable: (cable: Submarine_Cable) => void;
}) => {
  const { t } = useTranslation();
  const { landing, cables, onCable } = props;
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <span className="World_Map_Landing_Dot" aria-hidden="true" />
        {t('worldMap.landingKicker')}
      </span>
      <h2 className="World_Map_Card_Title">{landing.name}</h2>
      <span className="World_Map_Card_Note">{t('worldMap.landingCables', { count: cables.length })}</span>
      {cables.length > 0 && (
        <ul className="World_Map_Card_Cables">
          {cables.map((cable) => (
            <li key={cable.id}>
              <button type="button" onClick={() => onCable(cable)}>
                <Cable_Swatch cable={cable} />
                {cable.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

/** O popup de um foco de incêndio: a potência, quando foi visto, por que satélite e com que confiança. */
export const Fire_Card = ({ fire, source }: { fire: Fire; source: 'viirs' | 'modis' | null }) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const level = fireLevel(fire.frp);
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <span className={`World_Map_Fire_Dot Level_${level}`} aria-hidden="true" />
        {t('worldMap.fireKicker')}
      </span>
      <h2 className="World_Map_Card_Title">{t(`worldMap.fireLevel_${level}`)}</h2>
      <dl className="World_Map_Facts">
        <dt>{t('worldMap.firePower')}</dt>
        <dd>{t('worldMap.fireMw', { value: number.format(fire.frp) })}</dd>
        <dt>{t('worldMap.fireSeen')}</dt>
        <dd>
          {time.format(fire.t)} ({fire.day ? t('worldMap.fireDay') : t('worldMap.fireNight')})
        </dd>
        {source && (
          <>
            <dt>{t('worldMap.fireSatellite')}</dt>
            <dd>{t(`worldMap.fireSource_${source}`)}</dd>
          </>
        )}
        <dt>{t('worldMap.fireConfidence')}</dt>
        <dd>{t(`worldMap.fireConfidence_${fire.confidence}`)}</dd>
        <dt>{t('worldMap.coordinates')}</dt>
        <dd>
          {fire.lat.toLocaleString(locale)}, {fire.lon.toLocaleString(locale)}
        </dd>
      </dl>
      <p className="World_Map_Card_Note">{t('worldMap.fireNote')}</p>
      <div className="World_Map_Card_Links">
        <a
          className="World_Map_Source"
          href={`https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${fire.lon},${fire.lat},10.0z`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('worldMap.openFirms')}
        </a>
      </div>
    </div>
  );
};

// Onde se vê mais sobre um indicador, na fonte dele
const threatLink = (threat: Cyber_Threat): string | null => {
  switch (threat.source) {
    case 'feodo':
      return `https://feodotracker.abuse.ch/browse/host/${encodeURIComponent(threat.host)}/`;
    case 'c2intel':
      return 'https://github.com/drb-ra/C2IntelFeeds';
    case 'threatfox':
      return threat.ref ? `https://threatfox.abuse.ch/ioc/${encodeURIComponent(threat.ref)}/` : null;
    case 'otx':
      return threat.ref ? `https://otx.alienvault.com/pulse/${encodeURIComponent(threat.ref)}` : null;
    case 'urlhaus':
      return threat.ref ? `https://urlhaus.abuse.ch/url/${encodeURIComponent(threat.ref)}/` : null;
    case 'blocklist':
      return `https://www.blocklist.de/en/view.html?ip=${encodeURIComponent(threat.host)}`;
    default:
      return null;
  }
};

/** Uma ameaça informática: o que é, o host, onde fica (pelo IP) e a ligação à fonte. */
export const Threat_Card = ({ threat }: { threat: Cyber_Threat }) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const time = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const link = threatLink(threat);
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <span className={`World_Map_Threat_Dot Category_${threat.category}`} aria-hidden="true" />
        {t(`worldMap.threatCategory_${threat.category}`)}
      </span>
      <h2 className="World_Map_Card_Title">{threatLabel(threat, t)}</h2>
      <dl className="World_Map_Facts">
        <dt>{t('worldMap.threatHost')}</dt>
        <dd>{threat.port ? `${threat.host}:${threat.port}` : threat.host}</dd>
        {threat.city && (
          <>
            <dt>{t('worldMap.threatPlace')}</dt>
            <dd>{threat.city}</dd>
          </>
        )}
        {threat.as && (
          <>
            <dt>{t('worldMap.threatNetwork')}</dt>
            <dd>{threat.as}</dd>
          </>
        )}
        {threat.firstSeen && (
          <>
            <dt>{t('worldMap.threatSeen')}</dt>
            <dd>{time.format(threat.firstSeen)}</dd>
          </>
        )}
        {threat.confidence !== null && (
          <>
            <dt>{t('worldMap.threatConfidence')}</dt>
            <dd>{threat.confidence}%</dd>
          </>
        )}
        <dt>{t('worldMap.threatSourceLabel')}</dt>
        <dd>{t(`worldMap.threatSource_${threat.source}`)}</dd>
      </dl>
      <p className="World_Map_Card_Note">{t('worldMap.threatNote')}</p>
      {link && (
        <div className="World_Map_Card_Links">
          <a className="World_Map_Source" href={link} target="_blank" rel="noopener noreferrer">
            {t('worldMap.threatOpen')}
          </a>
        </div>
      )}
    </div>
  );
};

/** Uma vítima de ransomware: o grupo que a publicou, quando, o setor e o país. */
export const Victim_Card = ({ victim }: { victim: Ransomware_Victim }) => {
  const { t, i18n } = useTranslation();
  const time = new Intl.DateTimeFormat(localeOf(i18n.language), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <span className="World_Map_Threat_Dot Category_ransomware" aria-hidden="true" />
        {t('worldMap.threatLayer_ransomware')}
      </span>
      <h2 className="World_Map_Card_Title">{victim.victim}</h2>
      <dl className="World_Map_Facts">
        <dt>{t('worldMap.victimGroup')}</dt>
        <dd>{victim.group}</dd>
        {victim.discovered && (
          <>
            <dt>{t('worldMap.victimDiscovered')}</dt>
            <dd>{time.format(victim.discovered)}</dd>
          </>
        )}
        {victim.sector && (
          <>
            <dt>{t('worldMap.victimSector')}</dt>
            <dd>{victim.sector}</dd>
          </>
        )}
        <dt>{t('worldMap.country')}</dt>
        <dd>{countryName(victim.country)}</dd>
      </dl>
      <p className="World_Map_Card_Note">{t('worldMap.victimNote')}</p>
      <div className="World_Map_Card_Links">
        <a
          className="World_Map_Source"
          href={`https://www.ransomware.live/group/${encodeURIComponent(victim.group.toLowerCase())}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('worldMap.victimOpen')}
        </a>
      </div>
    </div>
  );
};

/** Um par de ataques DDoS de um país para outro (Cloudflare Radar). */
export const Attack_Card = ({ attack }: { attack: Attack_Pair }) => {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(localeOf(i18n.language), { maximumFractionDigits: 2 });
  return (
    <div className="World_Map_Card">
      <span className="World_Map_Kicker">
        <span className="World_Map_Threat_Dot Category_ddos" aria-hidden="true" />
        {t(`worldMap.ddosLayer_${attack.layer}`)}
      </span>
      <h2 className="World_Map_Card_Title">
        {countryName(attack.origin)} → {countryName(attack.target)}
      </h2>
      <dl className="World_Map_Facts">
        <dt>{t('worldMap.ddosShare')}</dt>
        <dd>{number.format(attack.value)}%</dd>
      </dl>
      <p className="World_Map_Card_Note">{t(`worldMap.ddosNote_${attack.layer}`)}</p>
      <div className="World_Map_Card_Links">
        <a
          className="World_Map_Source"
          href={`https://radar.cloudflare.com/security/${attack.layer === 3 ? 'network-layer' : 'application-layer'}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('worldMap.ddosOpen')}
        </a>
      </div>
    </div>
  );
};

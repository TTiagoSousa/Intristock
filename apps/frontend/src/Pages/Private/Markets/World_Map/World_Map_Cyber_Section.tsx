import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  THREAT_CATEGORIES,
  type Attack_Pair,
  type Cyber_Threat,
  type Ransomware_Victim,
} from '../../../../Hooks/Markets/useCyberThreats';
import { localeOf } from '../../../../utils/locale';
import { countryName, threatLabel } from './worldMapData';

export interface Country_Cyber {
  threats: Cyber_Threat[];
  victims: Ransomware_Victim[];
  attacks: Attack_Pair[];
}

interface World_Map_Cyber_Section_Props {
  // O país do painel (ISO numérico) e o que dele há em cada camada das ameaças
  countryId: string;
  cyber: Country_Cyber;
  onThreat: (threat: Cyber_Threat) => void;
  onVictim: (victim: Ransomware_Victim) => void;
  onAttack: (attack: Attack_Pair) => void;
}

// Quantos de cada lista antes do «Mostrar mais»
const PAGE_SIZE = 10;

/** As ameaças informáticas de um país no painel: as contas por categoria, as famílias, os ataques DDoS, as vítimas e os pontos. */
const World_Map_Cyber_Section = ({ countryId, cyber, onThreat, onVictim, onAttack }: World_Map_Cyber_Section_Props) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  const [shown, setShown] = useState({ key: '', threats: PAGE_SIZE, victims: PAGE_SIZE });
  const size = shown.key === countryId ? shown : { key: countryId, threats: PAGE_SIZE, victims: PAGE_SIZE };
  const { threats, victims, attacks } = cyber;
  const total = threats.length + victims.length + attacks.length;
  if (!total) return null;

  // As famílias e os serviços que mais aparecem
  const labels = new Map<string, number>();
  for (const threat of threats) {
    const label = threatLabel(threat, t);
    labels.set(label, (labels.get(label) ?? 0) + 1);
  }
  const topLabels = [...labels.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  // Os ataques: os que saem do país e os que chegam a ele, os maiores primeiro
  const outgoing = attacks.filter((attack) => attack.origin === countryId).sort((a, b) => b.value - a.value);
  const incoming = attacks.filter((attack) => attack.target === countryId).sort((a, b) => b.value - a.value);
  const recentVictims = [...victims].sort((a, b) => (b.discovered ?? 0) - (a.discovered ?? 0));
  const sortedThreats = [...threats].sort(
    (a, b) =>
      THREAT_CATEGORIES.indexOf(a.category) - THREAT_CATEGORIES.indexOf(b.category) ||
      (b.firstSeen ?? 0) - (a.firstSeen ?? 0),
  );

  const attackRow = (attack: Attack_Pair, other: string) => (
    <li key={attack.id}>
      <button type="button" className="World_Map_Row" onClick={() => onAttack(attack)}>
        <span className="World_Map_Threat_Dot Category_ddos" aria-hidden="true" />
        <span className="World_Map_Row_Body">
          <span className="World_Map_Row_Title">{countryName(other)}</span>
          <span className="World_Map_Row_Meta">{t(`worldMap.ddosLayer_${attack.layer}`)}</span>
        </span>
        <span className="World_Map_Row_Count">{number.format(attack.value)}%</span>
      </button>
    </li>
  );

  return (
    <>
      <h3 className="World_Map_Section">
        {t('worldMap.layersThreats')} ({number.format(total)})
      </h3>
      <div className="World_Map_Base_Kinds">
        {THREAT_CATEGORIES.map((category) => {
          const count = threats.filter((item) => item.category === category).length;
          return count ? (
            <span key={category}>
              <span className={`World_Map_Threat_Dot Category_${category}`} aria-hidden="true" />
              {t(`worldMap.threatCategory_${category}`)} {number.format(count)}
            </span>
          ) : null;
        })}
        {victims.length > 0 && (
          <span>
            <span className="World_Map_Threat_Dot Category_ransomware" aria-hidden="true" />
            {t('worldMap.threatLayer_ransomware')} {number.format(victims.length)}
          </span>
        )}
      </div>

      {topLabels.length > 0 && (
        <>
          <h4 className="World_Map_Subsection">{t('worldMap.cyberTopLabels')}</h4>
          <ul className="World_Map_Places">
            {topLabels.map(([label, count]) => (
              <li key={label}>
                <span>{label}</span>
                <span className="World_Map_Row_Count">{number.format(count)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {outgoing.length > 0 && (
        <>
          <h4 className="World_Map_Subsection">{t('worldMap.cyberOutgoing')}</h4>
          <ul className="World_Map_List">{outgoing.map((attack) => attackRow(attack, attack.target))}</ul>
        </>
      )}
      {incoming.length > 0 && (
        <>
          <h4 className="World_Map_Subsection">{t('worldMap.cyberIncoming')}</h4>
          <ul className="World_Map_List">{incoming.map((attack) => attackRow(attack, attack.origin))}</ul>
        </>
      )}

      {recentVictims.length > 0 && (
        <>
          <h4 className="World_Map_Subsection">{t('worldMap.cyberVictims')}</h4>
          <ul className="World_Map_List">
            {recentVictims.slice(0, size.victims).map((victim) => (
              <li key={victim.id}>
                <button type="button" className="World_Map_Row" onClick={() => onVictim(victim)}>
                  <span className="World_Map_Threat_Dot Category_ransomware" aria-hidden="true" />
                  <span className="World_Map_Row_Body">
                    <span className="World_Map_Row_Title">{victim.victim}</span>
                    <span className="World_Map_Row_Meta">
                      {victim.group}
                      {victim.sector ? ` · ${victim.sector}` : ''}
                      {victim.discovered ? ` · ${date.format(victim.discovered)}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {recentVictims.length > size.victims && (
            <button
              type="button"
              className="World_Map_More"
              onClick={() => setShown({ ...size, key: countryId, victims: size.victims + PAGE_SIZE * 2 })}
            >
              {t('worldMap.showMore', {
                count: Math.min(PAGE_SIZE * 2, recentVictims.length - size.victims),
                total: recentVictims.length - size.victims,
              })}
            </button>
          )}
        </>
      )}

      {sortedThreats.length > 0 && (
        <>
          <h4 className="World_Map_Subsection">{t('worldMap.cyberHosts')}</h4>
          <ul className="World_Map_List">
            {sortedThreats.slice(0, size.threats).map((threat) => (
              <li key={threat.id}>
                <button type="button" className="World_Map_Row" onClick={() => onThreat(threat)}>
                  <span className={`World_Map_Threat_Dot Category_${threat.category}`} aria-hidden="true" />
                  <span className="World_Map_Row_Body">
                    <span className="World_Map_Row_Title">{threatLabel(threat, t)}</span>
                    <span className="World_Map_Row_Meta">
                      {threat.port ? `${threat.host}:${threat.port}` : threat.host}
                      {threat.city ? ` · ${threat.city}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {sortedThreats.length > size.threats && (
            <button
              type="button"
              className="World_Map_More"
              onClick={() => setShown({ ...size, key: countryId, threats: size.threats + PAGE_SIZE * 2 })}
            >
              {t('worldMap.showMore', {
                count: Math.min(PAGE_SIZE * 2, sortedThreats.length - size.threats),
                total: sortedThreats.length - size.threats,
              })}
            </button>
          )}
        </>
      )}
    </>
  );
};

export default World_Map_Cyber_Section;

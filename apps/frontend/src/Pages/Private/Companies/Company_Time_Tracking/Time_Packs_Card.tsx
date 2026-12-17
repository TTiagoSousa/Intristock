import { useTranslation } from 'react-i18next';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { formatDuration, type Time_Pack } from '../../../../Hooks/Companies/useTimeTracking';
import { formatDateOnly } from '../../../../utils/dates';

interface Time_Packs_Card_Props {
  packs: Time_Pack[];
  format: (value: number) => string;
  locale: string;
  canManage: boolean;
  onNewPack: (clientId: string) => void;
}

/**
 * Os clientes que pagam horas adiantadas (packs): o último pack, quanto já se gastou do que
 * compraram e o que falta — ou, gasto tudo, as horas que já passaram e estão por pagar.
 */
const Time_Packs_Card = ({ packs, format, locale, canManage, onNewPack }: Time_Packs_Card_Props) => {
  const { t } = useTranslation();

  return (
    <div className="Card Time_Tracking_Card">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('timeTracking.packsTitle')}</span>
          <span className="Card_Subtitle">{t('timeTracking.packsSubtitle')}</span>
        </div>
      </div>
      <div className="Time_Tracking_Body">
        <div className="Time_Packs">
          {packs.map((pack) => {
            const over = pack.leftSeconds <= 0 && pack.overSeconds > 0;
            const used = pack.boughtSeconds > 0 ? Math.min(pack.usedSeconds / pack.boughtSeconds, 1) : 0;
            return (
              <div key={pack.clientId} className={`Time_Pack${over ? ' Over' : ''}`}>
                <div className="Time_Pack_Head">
                  <div className="Time_Tracking_List_Text">
                    <span className="Time_Tracking_Strong">{pack.name}</span>
                    <span className="Time_Tracking_Sub Num">
                      {t('timeTracking.packLast', {
                        date: formatDateOnly(pack.last.paidAt, locale, { day: '2-digit', month: 'short', year: 'numeric' }),
                        hours: formatDuration(pack.last.seconds),
                        amount: format(pack.last.grossAmount),
                      })}
                      {pack.count > 1 ? ` · ${t('timeTracking.packCount', { count: pack.count })}` : ''}
                    </span>
                  </div>
                  <span className={`Pill ${over ? 'Warn' : pack.leftSeconds > 0 ? 'Info' : 'Ok'}`}>
                    {over
                      ? t('timeTracking.packOver', { hours: formatDuration(pack.overSeconds) })
                      : pack.leftSeconds > 0
                        ? t('timeTracking.packLeft', { hours: formatDuration(pack.leftSeconds) })
                        : t('timeTracking.packDone')}
                  </span>
                </div>
                <div
                  className="Time_Pack_Track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(used * 100)}
                  aria-label={t('timeTracking.packUsed', {
                    used: formatDuration(pack.usedSeconds),
                    bought: formatDuration(pack.boughtSeconds),
                  })}
                >
                  <span className="Time_Pack_Fill" style={{ transform: `scaleX(${used})` }} />
                </div>
                {pack.items.length > 1 && (
                  <ul className="Time_Pack_Items">
                    {pack.items.map((item) => (
                      <li key={item.id} className="Time_Tracking_Sub Num">
                        <span>
                          {t('timeTracking.packItem', {
                            date: formatDateOnly(item.paidAt, locale, { day: '2-digit', month: 'short', year: 'numeric' }),
                            hours: formatDuration(item.seconds),
                            amount: format(item.grossAmount),
                          })}
                        </span>
                        <span>{t('timeTracking.packItemUsed', { used: formatDuration(item.usedSeconds) })}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="Time_Pack_Foot">
                  <span className="Time_Tracking_Sub Num">
                    {t('timeTracking.packUsed', {
                      used: formatDuration(pack.usedSeconds),
                      bought: formatDuration(pack.boughtSeconds),
                    })}
                    {over ? ` · ${t('timeTracking.packOverAmount', { amount: format(pack.overAmount) })}` : ''}
                  </span>
                  {canManage && (
                    <Simple_Button
                      text={t('timeTracking.packNew')}
                      onClick={() => onNewPack(pack.clientId)}
                      variant={over ? 'Primary' : 'Ghost'}
                      small
                      auto
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default Time_Packs_Card;

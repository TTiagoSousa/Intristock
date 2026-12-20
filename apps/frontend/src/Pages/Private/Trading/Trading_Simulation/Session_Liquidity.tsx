import { useTranslation } from 'react-i18next';
import type { Run_Session_Liquidity } from '../../../../Hooks/Trading/simulationRun';
import { Hour_Chart, Hour_Notice, Hour_Panel } from './Hour_Panel';
import type { Hour_Build } from './Hour_Panel';
import { hourLabel } from './factsheetFormat';
import { EVERY_OTHER_HOUR } from './hourTabFormat';
import { useSessionFormat } from './sessionFormat';

interface Props {
  sessionLiquidity: Run_Session_Liquidity;
  unit: string;
  language: string;
  asset: string;
}

/**
 * Sessões e gaps → Liquidez, da coluna `sessionLiquidity`: na linha toda, o volume do mercado
 * por hora de Lisboa (barras) contra os trades da estratégia (linha, no eixo da direita); por
 * baixo, lado a lado, o slippage estimado por hora e a tabela das sessões. O spread e o
 * slippage estimam-se das velas (sem livro de ordens): o simulador já fez as contas.
 */
const Session_Liquidity = ({ sessionLiquidity, unit, language, asset }: Props) => {
  const { t } = useTranslation();
  const format = useSessionFormat(unit, language);
  const count = (value: number) => format.number.format(value);
  const { hours, sessions } = sessionLiquidity;

  if (!sessionLiquidity.total) return <Hour_Notice text={t('trading.hourEntryEmpty')} />;

  const volumeChart: Hour_Build = (token) => ({
    categories: hours.map((row) => hourLabel(row.hour)),
    series: [
      {
        name: t('trading.sessionLiquidityVolume'),
        color: token('volume'),
        data: hours.map((row) => row.volume),
      },
    ],
    overlays: [
      {
        type: 'line',
        name: t('trading.sessionLiquidityTrades'),
        data: hours.map((row) => row.trades),
        color: token('trades'),
        axis: 'right',
        width: 2,
      },
    ],
    legend: { show: true, position: 'top', align: 'start', marker: 'square' },
    categoryAxis: EVERY_OTHER_HOUR,
    valueFormatter: (value: number) => format.number.format(value),
    valueAxis: { min: 0, format: (value: number) => format.number.format(value) },
    rightAxis: { min: 0, format: (value: number) => format.number.format(value) },
  });

  const slippageChart: Hour_Build = (token) => ({
    categories: hours.map((row) => hourLabel(row.hour)),
    series: [
      {
        name: t('trading.sessionLiquiditySlippage'),
        color: token('slippage'),
        data: hours.map((row) => row.slippage),
      },
    ],
    categoryGap: 0.2,
    categoryAxis: EVERY_OTHER_HOUR,
    valueFormatter: (value: number) => format.pctN(value, 3),
    valueAxis: { min: 0, format: (value: number) => format.pctN(value, 2) },
  });

  // Acima da média: a hora ou a sessão em que entrar custa mais
  const high = (value: number | null) =>
    value != null && sessionLiquidity.slippage != null && value > sessionLiquidity.slippage ? 'Negative' : '';

  return (
    <div className="Hour_Tab_Grid">
      <Hour_Panel
        wide
        title={t('trading.sessionLiquidityVolumeTitle')}
        note={t('trading.sessionLiquidityVolumeNote', { asset })}
        help={t('trading.sessionLiquidityVolumeHelp')}
      >
        <Hour_Chart build={volumeChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.sessionLiquiditySlippageTitle')}
        note={t('trading.sessionLiquiditySlippageNote')}
        help={t('trading.sessionLiquiditySlippageHelp')}
      >
        <Hour_Chart build={slippageChart} />
      </Hour_Panel>
      <Hour_Panel
        title={t('trading.sessionLiquiditySessionsTitle')}
        note={t('trading.sessionLiquiditySessionsNote')}
        help={t('trading.sessionLiquiditySessionsHelp')}
      >
        <div className="Factsheet_Table_Scroll">
          <table className="Factsheet_Table Hour_Entry_Table">
            <thead>
              <tr>
                <th>{t('trading.hourEntryCol_session')}</th>
                <th className="Numeric">{t('trading.sessionCol_volume')}</th>
                <th className="Numeric">{t('trading.sessionCol_spread')}</th>
                <th className="Numeric">{t('trading.sessionCol_slippage')}</th>
                <th className="Numeric">{t('trading.hourEntryCol_trades')}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((row) => (
                <tr key={row.session}>
                  <td>
                    {t(`trading.hourEntrySession_${row.session}`)} ({hourLabel(row.from)}–{hourLabel(row.to)})
                  </td>
                  <td className="Numeric">{format.signed(row.volumeVsMean, 0)}</td>
                  <td className="Numeric">{format.pctN(row.spread, 3)}</td>
                  <td className={`Numeric ${high(row.slippage)}`}>{format.pctN(row.slippage, 3)}</td>
                  <td className="Numeric">{count(row.trades)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Hour_Panel>
    </div>
  );
};

export default Session_Liquidity;

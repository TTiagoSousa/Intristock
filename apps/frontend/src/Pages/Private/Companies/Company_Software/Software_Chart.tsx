import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Month_Chart, { type Month_Chart_Series } from '../../../../Components/Charts/Month_Chart/Month_Chart';
import { localeOf } from '../../../../utils/locale';
import type { Software_Detail } from '../../../../Hooks/Companies/useSoftware';
import { SOFTWARE_CHART_MONTHS } from './softwareFormat';

type Chart_Kind = 'bars' | 'lines';

const CHART_KIND_KEY = 'intristock-software-chart';

const readKind = (): Chart_Kind => {
  try {
    return localStorage.getItem(CHART_KIND_KEY) === 'lines' ? 'lines' : 'bars';
  } catch {
    return 'bars';
  }
};

interface Software_Chart_Props {
  byMonth: Software_Detail['byMonth'];
  months: number;
  onMonths: (months: number) => void;
  format: (value: number) => string;
}

/**
 * Os custos e as receitas de cada mês de um software (na moeda da empresa, só os concluídos), em
 * barras ou em linhas, como o gráfico dos Pagamentos. As contas são do backend; a escolha
 * barras/linhas fica no browser.
 */
const Software_Chart = ({ byMonth, months, onMonths, format }: Software_Chart_Props) => {
  const { t, i18n } = useTranslation();
  const groupId = useId();
  const [kind, setKind] = useState<Chart_Kind>(readKind);
  const locale = localeOf(i18n.language);

  const chooseKind = (next: Chart_Kind) => {
    setKind(next);
    try {
      localStorage.setItem(CHART_KIND_KEY, next);
    } catch {
      // Sem armazenamento fica só nesta visita
    }
  };

  const monthDate = (month: string) => new Date(`${month}-01T00:00:00Z`);
  const shortLabel = (month: string) =>
    `${monthDate(month).toLocaleDateString(locale, { month: 'short', timeZone: 'UTC' }).replace('.', '')} ${month.slice(2, 4)}`;
  const longLabel = (month: string) =>
    monthDate(month).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const compact = (value: number) =>
    new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value);

  const series: Month_Chart_Series[] = [
    {
      id: 'income',
      name: t('software.cardIncome'),
      values: byMonth.map((row) => row.income),
      colorToken: '--software-chart-income',
    },
    {
      id: 'costs',
      name: t('software.cardCosts'),
      values: byMonth.map((row) => row.costs),
      colorToken: '--software-chart-costs',
    },
  ];
  const hasData = byMonth.some((row) => row.costs > 0 || row.income > 0);

  return (
    <div className="Card Earnings_Card">
      <div className="Card_Header">
        <div className="Card_Header_Text">
          <span className="Card_Title">{t('software.chartTitle')}</span>
          <span className="Card_Subtitle">{t('software.chartSubtitle')}</span>
        </div>
        <div className="Earnings_Controls">
          <div className="Tabs" role="group" aria-labelledby={`${groupId}-months`}>
            <span id={`${groupId}-months`} hidden>
              {t('software.chartTitle')}
            </span>
            {SOFTWARE_CHART_MONTHS.map((option) => (
              <button
                key={option}
                type="button"
                className={months === option ? 'Active' : ''}
                aria-pressed={months === option}
                onClick={() => onMonths(option)}
              >
                {t('software.months', { count: option })}
              </button>
            ))}
          </div>
          <div className="Tabs">
            {(['bars', 'lines'] as Chart_Kind[]).map((option) => (
              <button
                key={option}
                type="button"
                className={kind === option ? 'Active' : ''}
                aria-pressed={kind === option}
                onClick={() => chooseKind(option)}
              >
                {t(`software.${option}`)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="Earnings_Chart">
        {hasData ? (
          <Month_Chart
            kind={kind}
            categories={byMonth.map((row) => shortLabel(row.month))}
            labels={byMonth.map((row) => longLabel(row.month))}
            series={series}
            format={format}
            compact={compact}
          />
        ) : (
          <span className="Earnings_Message">{t('software.noChartData')}</span>
        )}
      </div>
    </div>
  );
};

export default Software_Chart;

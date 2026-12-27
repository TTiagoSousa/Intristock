import { useTranslation } from 'react-i18next';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import type { Invoice_Ageing_Buckets, Invoice_Summary } from '../../../../Hooks/Companies/useCompanyInvoices';

const BUCKETS = ['notDue', 'days0to30', 'days31to60', 'days61to90', 'days90plus'] as const;

/**
 * A antiguidade do que está por pagar e por receber, na moeda da empresa: dois cartões com o
 * total em aberto e o em atraso, e a tabela por dias de atraso (ainda não venceu, 0–30, 31–60,
 * 61–90, mais de 90).
 */
const Invoice_Ageing = ({ summary }: { summary: Invoice_Summary }) => {
  const { t } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const money = (value: number) => formatIn(value, summary.currency);
  const rows: [string, Invoice_Ageing_Buckets][] = [
    ['payable', summary.payable],
    ['receivable', summary.receivable],
  ];

  return (
    <>
      <div className="Grid Auto_240">
        <div className={`Card Tile Wave_Tile ${summary.payable.overdue > 0 ? 'Down' : 'Gold'}`}>
          <span className="Eyebrow">{t('invoices.ageing.payable')}</span>
          <span className="Tile_Value">{money(summary.payable.total)}</span>
          <span className="Tile_Foot">
            {t('invoices.ageing.foot', {
              count: summary.payable.count,
              overdue: money(summary.payable.overdue),
            })}
          </span>
        </div>
        <div className={`Card Tile Wave_Tile ${summary.receivable.overdue > 0 ? 'Warn' : 'Up'}`}>
          <span className="Eyebrow">{t('invoices.ageing.receivable')}</span>
          <span className="Tile_Value">{money(summary.receivable.total)}</span>
          <span className="Tile_Foot">
            {t('invoices.ageing.foot', {
              count: summary.receivable.count,
              overdue: money(summary.receivable.overdue),
            })}
          </span>
        </div>
      </div>

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('invoices.ageing.title')}</span>
            <span className="Card_Subtitle">
              {t('invoices.ageing.subtitle', { currency: summary.currency.shortCode })}
            </span>
          </div>
        </div>
        <div className="Page_Table_Scroll">
          <table className="Page_Table Invoice_Ageing_Table">
            <thead>
              <tr>
                <th />
                {BUCKETS.map((bucket) => (
                  <th key={bucket} className="Right">
                    {t(`invoices.ageing.${bucket}`)}
                  </th>
                ))}
                <th className="Right">{t('invoices.ageing.total')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([direction, buckets]) => (
                <tr key={direction}>
                  <td>{t(`invoices.direction_${direction}`)}</td>
                  {BUCKETS.map((bucket) => (
                    <td key={bucket} className={`Numeric${bucket !== 'notDue' && buckets[bucket] > 0 ? ' Late' : ''}`}>
                      {money(buckets[bucket])}
                    </td>
                  ))}
                  <td className="Numeric">{money(buckets.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
};

export default Invoice_Ageing;

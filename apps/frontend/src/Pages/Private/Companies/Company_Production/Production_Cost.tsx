import { useTranslation } from 'react-i18next';
import type { Production } from '../../../../Hooks/Companies/useCompanyProductions';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';

export type Money_Currency = Parameters<ReturnType<typeof useCurrencyFormat>['formatIn']>[1];

// A decomposição do custo de uma produção: as matérias-primas, as horas de máquina e a
// mão de obra, o total e o custo por peça (num rascunho a estimativa de agora; numa
// concluída o que ficou congelado)
const Production_Cost = ({ production, currency }: { production: Production; currency: Money_Currency }) => {
  const { t } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const money = (value: number, decimals = 2) => formatIn(value, currency, decimals);
  const { breakdown } = production;

  if (!breakdown) {
    return (
      <div className="Production_Cost">
        <span className="Field_Hint">{t('production.costCancelled')}</span>
        {production.totalCost !== null && (
          <div className="Production_Cost_Totals">
            <span>{t('production.costTotal')}</span>
            <span className="Num">{money(Number(production.totalCost))}</span>
            <span>{t('production.costUnit')}</span>
            <span className="Num">{money(Number(production.unitCost ?? 0), 4)}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="Production_Cost">
      <span className="Field_Hint">
        {t(breakdown.estimated ? 'production.costEstimated' : 'production.costFrozen')}{' '}
        {t(`production.costMethod_${production.costMethod}`)}
      </span>

      {breakdown.shortfalls.map((short) => (
        <span key={short.itemId} className="Field_Hint Field_Hint_Error" role="alert">
          {t('production.shortfall', {
            item: short.itemName,
            available: short.available,
            requested: short.requested,
            unit: short.stockUnit ?? '',
          })}
        </span>
      ))}
      {breakdown.missingRates.length > 0 && (
        <span className="Field_Hint Field_Hint_Error" role="alert">
          {t('production.missingRate', { assets: breakdown.missingRates.join(', ') })}
        </span>
      )}

      <div className="Page_Table_Scroll">
        <table className="Page_Table">
          <thead>
            <tr>
              <th>{t('production.costColumnLine')}</th>
              <th className="Right">{t('production.costColumnQuantity')}</th>
              <th className="Right">{t('production.costColumnUnit')}</th>
              <th className="Right">{t('production.costColumnCost')}</th>
            </tr>
          </thead>
          <tbody>
            {breakdown.inputs.map((line) => (
              <tr key={line.itemId}>
                <td>
                  {line.itemName}
                  {line.available !== undefined && (
                    <span className="Production_Line_Hint">
                      {t('production.costAvailable', { available: line.available, unit: line.stockUnit ?? '' })}
                    </span>
                  )}
                </td>
                <td className="Amount">
                  {line.quantity} {line.stockUnit ?? ''}
                </td>
                <td className="Amount">{money(line.unitCost, 4)}</td>
                <td className="Amount">{money(line.cost)}</td>
              </tr>
            ))}
            {breakdown.machines.map((line) => (
              <tr key={line.assetId}>
                <td>{line.assetName}</td>
                <td className="Amount">{line.hours} h</td>
                <td className="Amount">
                  {line.costPerHour === null ? '—' : t('production.perHour', { value: money(line.costPerHour, 4) })}
                </td>
                <td className="Amount">{money(line.cost)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>{t('production.costInputs')}</td>
              <td className="Amount">{money(breakdown.inputsCost)}</td>
            </tr>
            <tr>
              <td colSpan={3}>{t('production.costMachines')}</td>
              <td className="Amount">{money(breakdown.machinesCost)}</td>
            </tr>
            <tr>
              <td colSpan={3}>{t('production.costLabor')}</td>
              <td className="Amount">{money(breakdown.laborCost)}</td>
            </tr>
            <tr className="Production_Cost_Total">
              <td colSpan={3}>{t('production.costTotal')}</td>
              <td className="Amount">{money(breakdown.totalCost)}</td>
            </tr>
            <tr className="Production_Cost_Total">
              <td colSpan={3}>
                {t('production.costUnit')} ({Number(production.outputQuantity)} {production.outputItem.stockUnit ?? ''})
              </td>
              <td className="Amount">{money(breakdown.unitCost, 4)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

export default Production_Cost;

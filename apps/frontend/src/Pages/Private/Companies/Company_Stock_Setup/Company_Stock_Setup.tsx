import { useState } from 'react';
import { useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import { useStockCostMethod, type StockCostMethod } from '../../../../Hooks/Companies/useStockCostMethod';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import './Company_Stock_Setup.scss';

const METHODS: StockCostMethod[] = ['average', 'fifo'];

// A configuração do stock: o método de custeio (médio ponderado ou FIFO). Trocar
// revaloriza o que está em mão, por isso mostra antes o valor pelos dois e pergunta.
const Company_Stock_Setup = () => {
  const { slug } = useParams();
  const { companies } = useCompanies();
  const { can } = useCompany();
  const { t } = useTranslation();
  const { formatIn } = useCurrencyFormat();

  const company = companies.find((item) => item.slug === slug);
  const { state, loading, save } = useStockCostMethod(company?.id);
  const [chosen, setChosen] = useState<StockCostMethod | null>(null);
  const [confirming, setConfirming] = useState(false);

  useBreadcrumbSegmentLabel(slug, company?.name);

  const money = (value: number) => formatIn(value, company?.currency, 2);
  const current = state?.method ?? 'average';
  const target = chosen ?? (current === 'average' ? 'fifo' : 'average');
  const valueOf = (method: StockCostMethod) =>
    method === 'fifo' ? (state?.totalValueFifo ?? 0) : (state?.totalValueAverage ?? 0);
  const difference = valueOf(target) - valueOf(current);
  const canEdit = can('settings.edit');

  return (
    <div className="Company_Stock_Setup">
      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('production.costMethod.title')}</span>
            <span className="Card_Subtitle">{t('production.costMethod.subtitle')}</span>
          </div>
        </div>

        {loading || !state ? (
          <span className="Empty_Message">{t('common.loading')}</span>
        ) : (
          <div className="Card_Body Stock_Setup_Body">
            <div className="Stock_Method_Options" role="radiogroup" aria-label={t('production.costMethod.title')}>
              {METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  role="radio"
                  aria-checked={target === method && method !== current}
                  disabled={!canEdit}
                  className={`Stock_Method_Option${method === current ? ' Current' : ''}${
                    method === target && method !== current ? ' Chosen' : ''
                  }`}
                  onClick={() => setChosen(method)}
                >
                  <span className="Stock_Method_Title">
                    {t(`production.costMethod.${method}`)}
                    {method === current && <span className="Pill">{t('production.costMethod.current')}</span>}
                  </span>
                  <span className="Field_Hint">{t(`production.costMethod.${method}Hint`)}</span>
                  <span className="Stock_Method_Value Num">{money(valueOf(method))}</span>
                </button>
              ))}
            </div>

            <div className="Stock_Method_Preview">
              <span className="Eyebrow">{t('production.costMethod.previewTitle')}</span>
              <div className="Stock_Method_Totals">
                <span>{t('production.costMethod.previewNow')}</span>
                <span className="Num">{money(valueOf(current))}</span>
                <span>{t('production.costMethod.previewNew')}</span>
                <span className="Num">{money(valueOf(target))}</span>
                <span>{t('production.costMethod.previewDifference')}</span>
                <span className={`Num ${difference < 0 ? 'Stock_Method_Down' : difference > 0 ? 'Stock_Method_Up' : ''}`}>
                  {difference > 0 ? '+' : ''}
                  {money(difference)}
                </span>
              </div>

              <span className="Eyebrow">{t('production.costMethod.previewItems')}</span>
              {state.items.length === 0 ? (
                <span className="Field_Hint">{t('production.costMethod.previewNoItems')}</span>
              ) : (
                <div className="Page_Table_Scroll">
                  <table className="Page_Table">
                    <thead>
                      <tr>
                        <th>{t('production.costMethod.columnItem')}</th>
                        <th className="Right">{t('production.costMethod.columnQuantity')}</th>
                        <th className="Right">{t(`production.costMethod.${current}`)}</th>
                        <th className="Right">{t(`production.costMethod.${target}`)}</th>
                        <th className="Right">{t('production.costMethod.previewDifference')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.items.map((row) => {
                        const now = current === 'fifo' ? row.fifoValue : row.averageValue;
                        const next = target === 'fifo' ? row.fifoValue : row.averageValue;
                        return (
                          <tr key={row.itemId}>
                            <td>{row.itemName}</td>
                            <td className="Amount">
                              {row.quantity} {row.stockUnit ?? ''}
                            </td>
                            <td className="Amount">{money(now)}</td>
                            <td className="Amount">{money(next)}</td>
                            <td className="Amount">{money(next - now)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <span className="Field_Hint">{t('production.costMethod.frozenNote')}</span>
            </div>
          </div>
        )}

        {state && (
          <div className="Card_Footer End">
            {!canEdit && <span className="Field_Hint">{t('production.costMethod.noPermission')}</span>}
            {canEdit && target !== current && (
              <Simple_Button
                text={t('production.costMethod.switch', { method: t(`production.costMethod.${target}`) })}
                small
                auto
                onClick={() => setConfirming(true)}
              />
            )}
          </div>
        )}
      </div>

      {confirming && (
        <Confirm_Popover
          title={t('production.costMethod.confirmTitle')}
          subtitle={t(`production.costMethod.${target}`)}
          message={t('production.costMethod.confirmMessage', {
            value: money(valueOf(target)),
            current: money(valueOf(current)),
          })}
          confirmText={t('production.costMethod.confirm')}
          danger={false}
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            if (await save(target)) {
              setConfirming(false);
              setChosen(null);
            }
          }}
        >
          <p className="Field_Hint">{t('production.costMethod.frozenNote')}</p>
        </Confirm_Popover>
      )}
    </div>
  );
};

export default Company_Stock_Setup;

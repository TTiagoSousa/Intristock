import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import { useCompanyAssetDetail, type AssetUsageRow } from '../../../../Hooks/Companies/useCompanyAssetDetail';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Pagination from '../../../../Components/Pagination/Global_Pagination/Global_Pagination';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Asset_Usage_Popover from './Asset_Usage_Popover';
import * as Icon from '../../../../Imports/icons';
import { localeOf } from '../../../../utils/locale';
import { formatDateOnly } from '../../../../utils/dates';
import '../Company_Assets_Register/Company_Assets_Register.scss';
import './Company_Asset.scss';

// A página de um ativo: o que vale (a amortização de hoje), o uso da máquina face à
// vida útil em horas, as horas registadas (à mão e das produções) e o mapa de
// amortizações ano a ano
const Company_Asset = () => {
  const { slug, assetId } = useParams();
  const { companies, loading: loadingCompanies } = useCompanies();
  const { can } = useCompany();
  const { t, i18n } = useTranslation();
  const { formatIn } = useCurrencyFormat();
  const navigate = useNavigate();

  const company = companies.find((item) => item.slug === slug);
  const detail = useCompanyAssetDetail(company?.id, assetId);
  const { asset, schedule } = detail;

  const [usageForm, setUsageForm] = useState<{ row?: AssetUsageRow } | null>(null);
  const [usageToDelete, setUsageToDelete] = useState<AssetUsageRow | null>(null);

  useBreadcrumbSegmentLabel(slug, company?.name);
  useBreadcrumbSegmentLabel(assetId, asset?.name);

  const locale = localeOf(i18n.language);
  const money = (value: number | null, decimals = 2) =>
    value === null ? '—' : formatIn(value, company?.currency, decimals);
  const registerPath = `/Companies/${slug}/ativos/registo`;

  const message = (text: string) => (
    <div className="Company_Asset">
      <span className="Empty_Message">{text}</span>
    </div>
  );

  if (loadingCompanies) return message(t('common.loading'));
  if (!company) return message(t('companies.notFound'));
  if (detail.notFound) return message(t('production.asset.notFound'));
  if (detail.loading || !asset) return message(t('common.loading'));

  const { usage } = asset;
  const usedPct = usage.usedPct === null ? null : Math.min(100, usage.usedPct);

  return (
    <div className="Company_Asset">
      <div className="Page_Head">
        <div>
          <h1>{asset.name}</h1>
          <div className="Page_Head_Sub">
            {t(`assets.category_${asset.category}`)} ·{' '}
            {t('production.asset.acquiredAt', { date: formatDateOnly(asset.acquisitionDate, locale) })} ·{' '}
            <span className={`Asset_Status ${asset.status}`}>{t(`assets.status_${asset.status}`)}</span>
          </div>
        </div>
        <div className="Page_Head_Actions">
          <Simple_Button text={t('production.asset.back')} variant="Ghost" small auto onClick={() => navigate(registerPath)} />
        </div>
      </div>

      <div className="Grid Auto_190">
        <div className="Card Tile">
          <span className="Eyebrow">{t('production.asset.value')}</span>
          <span className="Tile_Value">{money(Number(asset.acquisitionValue))}</span>
          <span className="Tile_Foot">{t('production.asset.rate', { rate: Number(asset.depreciationRate) })}</span>
        </div>
        <div className="Card Tile">
          <span className="Eyebrow">{t('production.asset.depreciated')}</span>
          <span className="Tile_Value">{money(asset.accumulatedDepreciation)}</span>
          <span className="Tile_Foot" />
        </div>
        <div className="Card Tile">
          <span className="Eyebrow">{t('production.asset.netValue')}</span>
          <span className="Tile_Value">{money(asset.netBookValue)}</span>
          <span className="Tile_Foot" />
        </div>
      </div>

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('production.usage.title')}</span>
          </div>
        </div>
        <div className="Card_Body">
          <div className="Grid Auto_190">
            <div className="Tile">
              <span className="Eyebrow">{t('production.usage.hoursUsed')}</span>
              <span className="Tile_Value">{usage.hoursUsed} h</span>
              <span className="Tile_Foot">
                {t('production.usage.hoursUsedHint', { manual: usage.manualHours, production: usage.productionHours })}
              </span>
            </div>
            <div className="Tile">
              <span className="Eyebrow">{t('production.usage.hoursLeft')}</span>
              <span className="Tile_Value">{usage.hoursLeft === null ? '—' : `${usage.hoursLeft} h`}</span>
              <span className="Tile_Foot">
                {usage.usefulLifeHours === null
                  ? t('production.usage.noLife')
                  : usage.overLife
                    ? t('production.usage.overLife')
                    : t('production.usage.hoursLeftOf', { life: usage.usefulLifeHours })}
              </span>
              {usedPct !== null && (
                <div className="Asset_Usage_Meter" aria-hidden="true">
                  <span className={usage.overLife ? 'Over' : ''} style={{ width: `${usedPct}%` }} />
                </div>
              )}
            </div>
            <div className="Tile">
              <span className="Eyebrow">{t('production.usage.costPerHour')}</span>
              <span className="Tile_Value">
                {usage.costPerHour === null ? '—' : t('production.perHour', { value: money(usage.costPerHour, 4) })}
              </span>
              <span className="Tile_Foot" />
            </div>
            <div className="Tile">
              <span className="Eyebrow">{t('production.usage.costConsumed')}</span>
              <span className="Tile_Value">{money(usage.costConsumed)}</span>
              <span className="Tile_Foot" />
            </div>
          </div>
        </div>
      </div>

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('production.usage.logTitle')}</span>
            <span className="Card_Subtitle">{t('production.usage.logCount', { count: detail.usageTotal })}</span>
          </div>
          <div className="Card_Header_Action">
            {can('assets.edit') && (
              <Simple_Button text={t('production.usage.add')} small auto onClick={() => setUsageForm({})} />
            )}
          </div>
        </div>

        {detail.usage.length === 0 ? (
          <span className="Empty_Message">{t('production.usage.logEmpty')}</span>
        ) : (
          <>
            <div className="Page_Table_Scroll">
              <table className="Page_Table">
                <thead>
                  <tr>
                    <th>{t('production.usage.columnDate')}</th>
                    <th className="Right">{t('production.usage.columnHours')}</th>
                    <th>{t('production.usage.columnSource')}</th>
                    <th>{t('production.usage.columnNote')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {detail.usage.map((row) => (
                    <tr key={row.id}>
                      <td className="Numeric Left">{formatDateOnly(row.date, locale)}</td>
                      <td className="Amount">{Number(row.hours)} h</td>
                      <td>
                        {row.production ? (
                          <button
                            type="button"
                            className="Asset_Usage_Link"
                            onClick={() => navigate(`/Companies/${slug}/producao/${row.production?.id}`)}
                          >
                            {t('production.usage.sourceProduction', { item: row.production.outputItem.name })}
                          </button>
                        ) : (
                          t('production.usage.sourceManual')
                        )}
                      </td>
                      <td className="Dim">{row.note ?? ''}</td>
                      <td className="Right">
                        {!row.productionId && can('assets.edit') && (
                          <div className="Asset_Actions">
                            <button
                              type="button"
                              className="Row_Action"
                              onClick={() => setUsageForm({ row })}
                              aria-label={t('common.edit')}
                            >
                              <Icon.Edit />
                            </button>
                            <button
                              type="button"
                              className="Row_Action Danger"
                              onClick={() => setUsageToDelete(row)}
                              aria-label={t('common.delete')}
                            >
                              <Icon.Trash />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Global_Pagination
              page={detail.usagePage}
              totalPages={detail.usageTotalPages}
              onPageChange={detail.setUsagePage}
              totalItems={detail.usageTotal}
              pageSize={detail.pageSize}
            />
          </>
        )}
      </div>

      <div className="Page_Card">
        <div className="Card_Header">
          <div className="Card_Header_Text">
            <span className="Card_Title">{t('production.schedule.title')}</span>
            {schedule && (
              <span className="Card_Subtitle">
                {t('production.schedule.subtitle', {
                  rate: Number(asset.depreciationRate),
                  depreciable: money(schedule.depreciable),
                })}
              </span>
            )}
          </div>
        </div>

        {!schedule || schedule.rows.length === 0 ? (
          <span className="Empty_Message">{t('production.schedule.empty')}</span>
        ) : (
          <div className="Page_Table_Scroll">
            <table className="Page_Table">
              <thead>
                <tr>
                  <th>{t('production.schedule.columnYear')}</th>
                  <th className="Right">{t('production.schedule.columnMonths')}</th>
                  <th className="Right">{t('production.schedule.columnOpening')}</th>
                  <th className="Right">{t('production.schedule.columnCharge')}</th>
                  <th className="Right">{t('production.schedule.columnAccumulated')}</th>
                  <th className="Right">{t('production.schedule.columnClosing')}</th>
                </tr>
              </thead>
              <tbody>
                {schedule.rows.map((row) => (
                  <tr key={row.year} className={row.projected ? 'Asset_Schedule_Projected' : ''}>
                    <td className="Numeric Left">
                      {row.year}
                      {row.projected && <span className="Asset_Schedule_Tag">{t('production.schedule.projected')}</span>}
                    </td>
                    <td className="Amount">{row.months}</td>
                    <td className="Amount">{money(row.opening)}</td>
                    <td className="Amount">{money(row.charge)}</td>
                    <td className="Amount">{money(row.accumulated)}</td>
                    <td className="Amount">{money(row.closing)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {usageForm && (
        <Asset_Usage_Popover
          assetName={asset.name}
          row={usageForm.row}
          onClose={() => setUsageForm(null)}
          onSubmit={async (payload) => {
            if (await detail.saveUsage(payload, usageForm.row?.id)) setUsageForm(null);
          }}
        />
      )}

      {usageToDelete && (
        <Confirm_Popover
          title={t('production.usage.deleteTitle')}
          subtitle={asset.name}
          message={t('production.usage.deleteMessage', {
            hours: Number(usageToDelete.hours),
            date: formatDateOnly(usageToDelete.date, locale),
          })}
          confirmText={t('common.delete')}
          onClose={() => setUsageToDelete(null)}
          onConfirm={async () => {
            if (await detail.deleteUsage(usageToDelete.id)) setUsageToDelete(null);
          }}
        />
      )}
    </div>
  );
};

export default Company_Asset;

import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { useCurrencyFormat } from '../../../../Hooks/useCurrencyFormat';
import { SOFTWARE_STATUSES, useSoftwareOverview } from '../../../../Hooks/Companies/useSoftware';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import Software_Shell from './Software_Shell';
import Software_Form_Popover from './Software_Form_Popover';
import Software_Labels_Popover from './Software_Labels_Popover';
import Software_Label_Chip from './Software_Label_Chip';
import Software_Chart from './Software_Chart';

type Company = {
  id: string;
  name: string;
  slug: string;
  currency: Parameters<ReturnType<typeof useCurrencyFormat>['formatIn']>[1];
};

const Dashboard_Body = ({ company }: { company: Company }) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const { formatIn } = useCurrencyFormat();
  const locale = localeOf(i18n.language);
  const [months, setMonths] = useState(12);
  const { data, error } = useSoftwareOverview(company.id, months);
  const [creating, setCreating] = useState(false);
  const [managingLabels, setManagingLabels] = useState(false);
  const pageOf = (slug: string) => `/Companies/${company.slug}/software/${slug}`;

  const head = (
    <div className="Page_Head">
      <div>
        <h1>{t('software.title')}</h1>
        <div className="Page_Head_Sub">{t('software.dashboardSubtitle')}</div>
      </div>
      <div className="Page_Head_Actions">
        <Simple_Button text={t('software.labelsButton')} onClick={() => setManagingLabels(true)} variant="Ghost" auto />
        {can('software.create') && (
          <Simple_Button text={t('software.newSoftware')} onClick={() => setCreating(true)} auto />
        )}
      </div>
    </div>
  );

  const popovers = (
    <>
      {creating && (
        <Software_Form_Popover
          companyId={company.id}
          companyName={company.name}
          onClose={() => setCreating(false)}
          onSaved={(software, partsError) => {
            setCreating(false);
            setAlert(
              partsError
                ? { open: true, message: t('software.partsSaveFailed', { error: partsError }), type: 'error' }
                : { open: true, message: t('software.created'), type: 'success' },
            );
            navigate(pageOf(software.slug));
          }}
        />
      )}
      {managingLabels && (
        <Software_Labels_Popover
          companyId={company.id}
          canEdit={can('software.edit')}
          onClose={() => setManagingLabels(false)}
        />
      )}
    </>
  );

  if (!data) {
    return (
      <>
        {head}
        <span className={`Earnings_Message${error ? ' Bad' : ''}`}>{error ?? t('common.loading')}</span>
        {popovers}
      </>
    );
  }

  const currency = data.currency ?? company.currency;
  // O sinal fica antes do símbolo: "-€17,87" e não "€-17,87"
  const money = (value: number) => `${value < 0 ? '-' : ''}${formatIn(Math.abs(value), currency)}`;
  const tone = (value: number) => (value < 0 ? 'Software_Negative' : value > 0 ? 'Software_Positive' : '');
  const date = (value: string) => formatDateOnly(value, locale, { day: '2-digit', month: 'short', year: 'numeric' });
  const topLabel = Math.max(1, ...data.labels.map((row) => row.count), data.unlabelled.count);
  const topIssues = Math.max(1, ...data.issues.map((row) => row.open));
  const openIssues = data.issues.reduce((sum, row) => sum + row.open, 0);
  const share = (value: number, top: number) => ({ width: `${(value / top) * 100}%` });

  if (data.counts.total === 0) {
    return (
      <>
        {head}
        <div className="Card">
          <div className="Empty_State">
            <span className="Empty_State_Title">{t('software.emptyTitle')}</span>
            <span className="Empty_State_Text">{t('software.emptyText')}</span>
            {can('software.create') && (
              <Simple_Button text={t('software.newSoftware')} onClick={() => setCreating(true)} auto />
            )}
          </div>
        </div>
        {popovers}
      </>
    );
  }

  return (
    <>
      {head}

      <div className="Grid Auto_190">
        <div className={`Card Tile Wave_Tile ${data.totals.net < 0 ? 'Down' : 'Accent'} Big`}>
          <span className="Eyebrow">{t('software.cardNet')}</span>
          <span className={`Tile_Value ${tone(data.totals.net)}`}>{money(data.totals.net)}</span>
          <div className="Tile_Foot">{t('software.cardAllTime')}</div>
        </div>
        <div className="Card Tile Wave_Tile Down">
          <span className="Eyebrow">{t('software.cardCosts')}</span>
          <span className="Tile_Value">{money(data.totals.costs)}</span>
          <div className="Tile_Foot">{t('software.cardPayments', { count: data.totals.count })}</div>
        </div>
        <div className="Card Tile Wave_Tile Up">
          <span className="Eyebrow">{t('software.cardIncome')}</span>
          <span className="Tile_Value">{money(data.totals.income)}</span>
          <div className="Tile_Foot">{t('software.cardAllTime')}</div>
        </div>
        <div className={`Card Tile Wave_Tile ${openIssues > 0 ? 'Warn' : 'Gold'}`}>
          <span className="Eyebrow">{t('software.cardSoftware')}</span>
          <span className="Tile_Value">{data.counts.total}</span>
          <div className="Tile_Foot">
            {SOFTWARE_STATUSES.filter((status) => data.counts.byStatus[status] > 0)
              .map((status) => `${t(`software.status_${status}`)} ${data.counts.byStatus[status]}`)
              .join(' · ')}
            {openIssues > 0 ? ` · ${t('software.cardOpenIssues', { count: openIssues })}` : ''}
          </div>
        </div>
      </div>

      <Software_Chart byMonth={data.byMonth} months={months} onMonths={setMonths} format={money} />

      <div className="Earnings_Panels">
        <div className="Card Earnings_Card">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('software.rankingTitle')}</span>
              <span className="Card_Subtitle">{t('software.rankingSubtitle')}</span>
            </div>
          </div>
          <div className="Table_Wrap">
            <table className="Table">
              <thead>
                <tr>
                  <th>{t('software.colName')}</th>
                  <th className="Right">{t('software.cardCosts')}</th>
                  <th className="Right">{t('software.cardIncome')}</th>
                  <th className="Right">{t('software.cardNet')}</th>
                </tr>
              </thead>
              <tbody>
                {data.ranking.map((row) => (
                  <tr
                    key={row.id}
                    className="Clickable"
                    tabIndex={0}
                    onClick={() => navigate(pageOf(row.slug))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') navigate(pageOf(row.slug));
                    }}
                  >
                    <td>
                      <span className={`Software_Name_Line Software_Mark_${row.color}`}>
                        <span className="Software_Dot" />
                        <span className="Software_Strong">{row.name}</span>
                      </span>
                    </td>
                    <td className="Right Num">{money(row.costs)}</td>
                    <td className="Right Num">{money(row.income)}</td>
                    <td className={`Right Num ${tone(row.net)}`}>{money(row.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="Card Earnings_Card">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('software.issuesBySoftwareTitle')}</span>
              <span className="Card_Subtitle">{t('software.issuesBySoftwareSubtitle')}</span>
            </div>
          </div>
          <div className="Earnings_Body">
            {data.issues.length === 0 ? (
              <span className="Earnings_Message">{t('software.issuesBySoftwareEmpty')}</span>
            ) : (
              <div className="Earnings_Shares">
                {data.issues.map((row) => (
                  <div key={row.id}>
                    <div className="Earnings_Share_Head">
                      <Link
                        className={`Software_Name_Line Software_Mark_${row.color}`}
                        to={`${pageOf(row.slug)}?tab=issues`}
                      >
                        <span className="Software_Dot" />
                        <span>{row.name}</span>
                        <span className="Earnings_Sub">
                          {' · '}
                          {t('software.issuesSplit', { issues: row.issues, pulls: row.pulls })}
                        </span>
                      </Link>
                      <span className="Num">{row.open}</span>
                    </div>
                    <div className="Earnings_Share_Track">
                      <div className="Earnings_Share_Fill Accent" style={share(row.open, topIssues)} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="Card Earnings_Card">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('software.byLabelTitle')}</span>
              <span className="Card_Subtitle">{t('software.byLabelSubtitle')}</span>
            </div>
          </div>
          <div className="Earnings_Body">
            {data.labels.length === 0 && data.unlabelled.count === 0 ? (
              <span className="Earnings_Message">{t('software.noChartData')}</span>
            ) : (
              <div className="Earnings_Shares">
                {[...data.labels]
                  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
                  .map((row) => (
                    <div key={row.id}>
                      <div className="Earnings_Share_Head">
                        <span className="Software_Name_Line">
                          <Software_Label_Chip label={row} />
                          <span className="Earnings_Sub">{t('software.labelCount', { count: row.count })}</span>
                        </span>
                        <span className={`Num ${tone(row.net)}`}>{money(row.net)}</span>
                      </div>
                      <div className="Earnings_Share_Track">
                        <div className="Earnings_Share_Fill Accent" style={share(row.count, topLabel)} />
                      </div>
                    </div>
                  ))}
                {data.unlabelled.count > 0 && (
                  <div>
                    <div className="Earnings_Share_Head">
                      <span>
                        {t('software.unlabelled')}{' '}
                        <span className="Earnings_Sub">
                          {t('software.labelCount', { count: data.unlabelled.count })}
                        </span>
                      </span>
                      <span className={`Num ${tone(data.unlabelled.net)}`}>{money(data.unlabelled.net)}</span>
                    </div>
                    <div className="Earnings_Share_Track">
                      <div
                        className="Earnings_Share_Fill Software_Share_Muted"
                        style={share(data.unlabelled.count, topLabel)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="Card Earnings_Card">
          <div className="Card_Header">
            <div className="Card_Header_Text">
              <span className="Card_Title">{t('software.upcomingTitle')}</span>
              <span className="Card_Subtitle">{t('software.upcomingSubtitle')}</span>
            </div>
          </div>
          <div className="Earnings_Body">
            {data.upcoming.length === 0 ? (
              <span className="Earnings_Message">{t('software.upcomingEmpty')}</span>
            ) : (
              <div className="Earnings_Upcoming">
                {data.upcoming.map((row) => (
                  <div key={row.id} className="Earnings_Upcoming_Row">
                    <div className="Earnings_Upcoming_Text">
                      <Link className={`Software_Name_Line Software_Mark_${row.color}`} to={pageOf(row.slug)}>
                        <span className="Software_Dot" />
                        <span className="Earnings_Strong">{row.name}</span>
                      </Link>
                      <span className="Earnings_Sub">
                        {date(row.launchedAt)} · {t(`software.status_${row.status}`)}
                      </span>
                    </div>
                    <span className="Earnings_Upcoming_Value Num">
                      {row.days === 0 ? t('software.upcomingToday') : t('software.upcomingIn', { count: row.days })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {popovers}
    </>
  );
};

/**
 * A visão geral do software da empresa (com o desenho dos dashboards das Finanças): o líquido,
 * os custos, as receitas e quantos de cada estado, por mês, cada um pelo líquido, as issues
 * abertas de cada um, as etiquetas (lista com barras) e os lançamentos que vêm.
 */
const Company_Software_Dashboard = () => (
  <Software_Shell>{(company) => <Dashboard_Body company={company} />}</Software_Shell>
);

export default Company_Software_Dashboard;

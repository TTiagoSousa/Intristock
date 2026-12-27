import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import { SOFTWARE_STATUSES, useSoftwareList } from '../../../../Hooks/Companies/useSoftware';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Software_Shell from './Software_Shell';
import Software_Form_Popover from './Software_Form_Popover';
import Software_Labels_Popover from './Software_Labels_Popover';
import Software_Label_Chip from './Software_Label_Chip';
import { STATUS_TONE } from './softwareFormat';

const List_Body = ({ company }: { company: { id: string; name: string; slug: string } }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setAlert } = useAlert();
  const { can } = useCompany();
  const { data, error, reload } = useSoftwareList(company.id);
  const [creating, setCreating] = useState(false);
  const [managingLabels, setManagingLabels] = useState(false);
  const [status, setStatus] = useState('');
  const [labelId, setLabelId] = useState('');
  const [search, setSearch] = useState('');
  const open = (slug: string) => navigate(`/Companies/${company.slug}/software/${slug}`);

  const labels = [
    ...new Map((data ?? []).flatMap((item) => item.labels).map((label) => [label.id, label])).values(),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const query = search.trim().toLowerCase();
  const visible = (data ?? []).filter(
    (item) =>
      (!status || item.status === status) &&
      (!labelId || item.labels.some((label) => label.id === labelId)) &&
      (!query ||
        item.name.toLowerCase().includes(query) ||
        (item.tagline ?? '').toLowerCase().includes(query) ||
        item.techStack.some((tech) => tech.toLowerCase().includes(query))),
  );

  return (
    <>
      <div className="Page_Head">
        <div>
          <h1>{t('software.title')}</h1>
          <div className="Page_Head_Sub">{t('software.subtitle')}</div>
        </div>
        <div className="Page_Head_Actions">
          <Simple_Button
            text={t('software.labelsButton')}
            onClick={() => setManagingLabels(true)}
            variant="Ghost"
            auto
          />
          {can('software.create') && (
            <Simple_Button text={t('software.newSoftware')} onClick={() => setCreating(true)} auto />
          )}
        </div>
      </div>

      {error && <span className="Earnings_Message Bad">{error}</span>}

      {!data ? (
        !error && <span className="Earnings_Message">{t('common.loading')}</span>
      ) : data.length === 0 ? (
        <div className="Card">
          <div className="Empty_State">
            <span className="Empty_State_Title">{t('software.emptyTitle')}</span>
            <span className="Empty_State_Text">{t('software.emptyText')}</span>
            {can('software.create') && (
              <Simple_Button text={t('software.newSoftware')} onClick={() => setCreating(true)} auto />
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="Card Earnings_Toolbar">
            <div className="Earnings_Filter Inline">
              <span className="Eyebrow">{t('software.colStatus')}</span>
              <div className="Tabs">
                {['', ...SOFTWARE_STATUSES].map((option) => (
                  <button
                    key={option || 'all'}
                    type="button"
                    className={status === option ? 'Active' : ''}
                    aria-pressed={status === option}
                    onClick={() => setStatus(option)}
                  >
                    {option ? t(`software.status_${option}`) : t('software.filterAll')}
                  </button>
                ))}
              </div>
            </div>
            {labels.length > 0 && (
              <div className="Earnings_Filter Inline Wide">
                <span className="Eyebrow">{t('software.labels')}</span>
                <Global_Dropdown
                  value={labelId}
                  onChange={(value) => setLabelId(String(value))}
                  options={[
                    { value: '', label: t('software.filterAll') },
                    ...labels.map((label) => ({ value: label.id, label: label.name })),
                  ]}
                />
              </div>
            )}
            <div className="Earnings_Register">
              <Global_Input
                value={search}
                maxLength={100}
                ariaLabel={t('software.filterSearch')}
                placeholder={t('software.listSearchPlaceholder')}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>

          <div className="Card Earnings_Card">
            <div className="Table_Head">
              <h2>{t('software.count', { count: visible.length })}</h2>
            </div>
            {visible.length === 0 ? (
              <div className="Earnings_Body">
                <span className="Earnings_Message">{t('software.listNoMatch')}</span>
              </div>
            ) : (
              <div className="Table_Wrap">
                <table className="Table">
                  <thead>
                    <tr>
                      <th>{t('software.colName')}</th>
                      <th>{t('software.colStatus')}</th>
                      <th>{t('software.colKind')}</th>
                      <th>{t('software.colPricing')}</th>
                      <th>{t('software.owner')}</th>
                      <th>{t('software.labels')}</th>
                      <th className="Right">{t('software.colPayments')}</th>
                      <th className="Right">{t('software.colParts')}</th>
                      <th className="Right">{t('software.colRepositories')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((item) => (
                      <tr
                        key={item.id}
                        className="Clickable"
                        tabIndex={0}
                        onClick={() => open(item.slug)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') open(item.slug);
                        }}
                      >
                        <td>
                          <div className={`Software_Name_Line Software_Mark_${item.color}`}>
                            <span className="Software_Dot" />
                            <div className="Software_Name_Cell">
                              <span className="Software_Strong">{item.name}</span>
                              {(item.tagline || item.website) && (
                                <span className="Software_Sub">
                                  {item.tagline ?? item.website?.replace(/^https?:\/\//, '')}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={`Pill ${STATUS_TONE[item.status]}`}>
                            <span className="Dot" />
                            {t(`software.status_${item.status}`)}
                          </span>
                        </td>
                        <td>{t(`software.kind_${item.kind}`)}</td>
                        <td>
                          {item.pricingModel ? t(`software.pricing_${item.pricingModel}`) : t('software.pricingNone')}
                        </td>
                        <td>{item.owner?.fullName ?? '—'}</td>
                        <td>
                          <div className="Software_Tags">
                            {item.labels.map((label) => (
                              <Software_Label_Chip key={label.id} label={label} />
                            ))}
                          </div>
                        </td>
                        <td className="Right Num">{item._count.payments}</td>
                        <td className="Right Num">{item._count.components}</td>
                        <td className="Right Num">{item._count.repositories}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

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
            reload();
            open(software.slug);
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
};

/**
 * Todo o software da empresa (módulo `software`): os filtros (estado, etiqueta, pesquisa) e a
 * lista com o estado, o tipo, o modelo de preço, o responsável e as etiquetas, o «Novo software»
 * e as «Etiquetas».
 */
const Company_Software = () => <Software_Shell>{(company) => <List_Body company={company} />}</Software_Shell>;

export default Company_Software;

import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompanies } from '../../../../Hooks/Companies/useCompanies';
import {
  useCompanyProduction,
  useProductionOptions,
  type Production,
  type ProductionOptions,
  type ProductionPayload,
} from '../../../../Hooks/Companies/useCompanyProductions';
import { useBreadcrumbSegmentLabel } from '../../../../Contexts/Breadcrumb_Context';
import { useCompany } from '../../../../Contexts/Company_Context';
import { useAlert } from '../../../../Contexts/Alert_Context';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Confirm_Popover from '../../../../Components/Confirm_Popover/Confirm_Popover';
import Production_Lines from './Production_Lines';
import Production_Cost, { type Money_Currency } from './Production_Cost';
import { localToday, formatDateOnly } from '../../../../utils/dates';
import { localeOf } from '../../../../utils/locale';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import '../../../../Components/Record_Page/Record_Page.scss';
import './Company_Production.scss';

type Production_Tab = 'general' | 'inputs' | 'machines' | 'cost';

export interface Production_Form_Values {
  date: string;
  outputItemId: string;
  outputQuantity: string;
  laborCost: string;
  notes: string;
  inputs: { itemId: string; quantity: string }[];
  machines: { assetId: string; hours: string }[];
}

const valuesOf = (production: Production | null): Production_Form_Values =>
  production
    ? {
        date: production.date.slice(0, 10),
        outputItemId: production.outputItemId,
        outputQuantity: String(Number(production.outputQuantity)),
        laborCost: production.laborCost === null ? '' : String(Number(production.laborCost)),
        notes: production.notes ?? '',
        inputs: production.inputs.map((input) => ({ itemId: input.itemId, quantity: String(input.quantity) })),
        machines: production.machines.map((machine) => ({ assetId: machine.assetId, hours: String(machine.hours) })),
      }
    : { date: localToday(), outputItemId: '', outputQuantity: '', laborCost: '', notes: '', inputs: [], machines: [] };

// A página de uma produção: …/producao/new-production cria um rascunho, …/producao/<id>
// abre uma (um rascunho muda-se e conclui-se; uma concluída só se lê, cancela ou apaga)
const Company_Production = () => {
  const { slug, productionId } = useParams();
  const { t } = useTranslation();
  const { companies, loading: loadingCompanies } = useCompanies();
  const company = companies.find((item) => item.slug === slug);

  const detail = useCompanyProduction(company?.id, productionId);
  const options = useProductionOptions(company?.id);

  useBreadcrumbSegmentLabel(slug, company?.name);
  useBreadcrumbSegmentLabel(
    productionId,
    detail.production ? `${detail.production.outputItem.name} × ${Number(detail.production.outputQuantity)}` : undefined,
  );

  const message = (text: string) => (
    <div className="Company_Production">
      <span className="Empty_Message">{text}</span>
    </div>
  );

  if (loadingCompanies) return message(t('common.loading'));
  if (!company) return message(t('companies.notFound'));
  if (productionId) {
    if (detail.notFound) return message(t('production.notFound'));
    if (detail.loading || !detail.production) return message(t('common.loading'));
  }

  return (
    <Production_Page
      key={detail.production?.id ?? 'new'}
      companySlug={company.slug}
      currency={company.currency}
      detail={detail}
      options={options}
    />
  );
};

interface Production_Page_Props {
  companySlug: string;
  currency: Money_Currency;
  detail: ReturnType<typeof useCompanyProduction>;
  options: ProductionOptions & { loading: boolean };
}

const Production_Page = ({ companySlug, currency, detail, options }: Production_Page_Props) => {
  const { t, i18n } = useTranslation();
  const { can } = useCompany();
  const { setAlert } = useAlert();
  const navigate = useNavigate();
  const { production } = detail;

  const listPath = `/Companies/${companySlug}/producao`;
  const isNew = !production;
  const status = production?.status ?? 'draft';
  const editable = status === 'draft' && can('production.create');

  const [tab, setTab] = useState<Production_Tab>('general');
  const [values, setValues] = useState<Production_Form_Values>(() => valuesOf(production));
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<'complete' | 'cancel' | 'delete' | null>(null);

  const set = <K extends keyof Production_Form_Values>(key: K, value: Production_Form_Values[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  // O que segue para a API, ou um erro para mostrar
  const payload = (): ProductionPayload | string => {
    if (!values.outputItemId) return t('production.outputRequired');
    if (!(Number(values.outputQuantity) > 0)) return t('production.quantityRequired');
    const inputs = values.inputs.map((line) => ({ itemId: line.itemId, quantity: Number(line.quantity) }));
    const machines = values.machines.map((line) => ({ assetId: line.assetId, hours: Number(line.hours) }));
    if ([...inputs.map((line) => [line.itemId, line.quantity] as const), ...machines.map((line) => [line.assetId, line.hours] as const)]
      .some(([id, amount]) => !id || !(amount > 0))) {
      return t('production.lineInvalid');
    }
    return {
      date: values.date,
      outputItemId: values.outputItemId,
      outputQuantity: Number(values.outputQuantity),
      inputs,
      machines,
      laborCost: values.laborCost === '' ? null : Number(values.laborCost),
      notes: values.notes.trim() || null,
    };
  };

  // Grava o rascunho; num novo, vai para a página dele
  const save = async () => {
    const body = payload();
    if (typeof body === 'string') {
      setAlert({ open: true, message: body, type: 'error' });
      return false;
    }
    setSaving(true);
    try {
      if (isNew) {
        const created = await detail.create(body);
        if (created) navigate(`${listPath}/${created.id}`, { replace: true });
        return Boolean(created);
      }
      return await detail.update(body);
    } finally {
      setSaving(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void save();
  };

  const itemOptions = options.items.map((item) => ({
    value: item.id,
    label: item.stockUnit ? `${item.name} (${item.stockUnit})` : item.name,
  }));
  const outputUnit = options.items.find((item) => item.id === values.outputItemId)?.stockUnit
    ?? production?.outputItem.stockUnit
    ?? '';

  const tabs: Production_Tab[] = isNew ? ['general', 'inputs', 'machines'] : ['general', 'inputs', 'machines', 'cost'];
  const title = production
    ? `${production.outputItem.name} × ${Number(production.outputQuantity)}`
    : t('production.createTitle');

  return (
    <div className="Company_Production">
      <form className="Form_Page Record_Page" onSubmit={submit}>
        <div className="Record_Page_Head">
          <div className="Record_Page_Title">
            <h1>{title}</h1>
            <span className={`Production_Status ${status}`}>{t(`production.status_${status}`)}</span>
            {isNew && <span className="Record_Page_Unsaved">{t('common.notSaved')}</span>}
          </div>

          <div className="Record_Page_Actions">
            <Simple_Button
              text={editable ? t('common.cancel') : t('common.back')}
              variant="Ghost"
              small
              auto
              onClick={() => navigate(listPath)}
            />
            {!isNew && status === 'completed' && can('production.delete') && (
              <Simple_Button
                text={t('production.cancelProduction')}
                variant="Ghost"
                small
                auto
                onClick={() => setConfirm('cancel')}
              />
            )}
            {editable && (
              <Simple_Button
                type="submit"
                text={isNew ? t('production.saveDraft') : t('common.save')}
                variant={isNew ? 'Primary' : 'Ghost'}
                disabled={saving}
                small
                auto
              />
            )}
            {!isNew && editable && (
              <Simple_Button
                text={t('production.complete')}
                disabled={saving}
                small
                auto
                onClick={() => setConfirm('complete')}
              />
            )}
          </div>
        </div>

        {production && status !== 'draft' && (
          <span className="Production_Readonly">
            {t('production.readOnlyCompleted', { date: formatDateOnly(production.date, localeOf(i18n.language)) })}
            {production.createdBy && ` · ${t('production.createdBy', { name: production.createdBy.fullName })}`}
          </span>
        )}

        <div className="Record_Page_Tabs" role="tablist">
          {tabs.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={tab === key ? 'Active' : ''}
              onClick={() => setTab(key)}
            >
              {t(`production.tab_${key}`)}
            </button>
          ))}
        </div>

        <div className="Record_Page_Main">
          {tab === 'general' && (
            <section className="Record_Section">
              <fieldset className="Form_Page_Body Record_Fieldset" disabled={!editable}>
                <div className="Form_Field">
                  <label htmlFor="production-date">{t('production.fieldDate')} *</label>
                  <Global_Input
                    id="production-date"
                    type="date"
                    value={values.date}
                    onChange={(event) => set('date', event.target.value)}
                  />
                </div>
                <div className="Form_Field">
                  <label htmlFor="production-output">{t('production.fieldOutput')} *</label>
                  <Global_Dropdown
                    id="production-output"
                    value={values.outputItemId}
                    onChange={(value) => set('outputItemId', String(value))}
                    placeholder={t('production.selectItem')}
                    options={itemOptions}
                    disabled={!editable}
                  />
                  <span className="Field_Hint">{t('production.fieldOutputHint')}</span>
                </div>
                <div className="Form_Field">
                  <label htmlFor="production-quantity">
                    {t('production.fieldOutputQuantity')} {outputUnit ? `(${outputUnit})` : ''} *
                  </label>
                  <Global_Input
                    id="production-quantity"
                    type="number"
                    value={values.outputQuantity}
                    onChange={(event) => set('outputQuantity', event.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="Form_Field">
                  <label htmlFor="production-labor">{t('production.fieldLabor')}</label>
                  <Global_Input
                    id="production-labor"
                    type="number"
                    value={values.laborCost}
                    onChange={(event) => set('laborCost', event.target.value)}
                    placeholder="0.00"
                  />
                  <span className="Field_Hint">{t('production.fieldLaborHint')}</span>
                </div>
                <div className="Form_Field Full_Width">
                  <label htmlFor="production-notes">{t('production.fieldNotes')}</label>
                  <textarea
                    id="production-notes"
                    className="Form_Textarea"
                    rows={3}
                    value={values.notes}
                    onChange={(event) => set('notes', event.target.value)}
                  />
                </div>
              </fieldset>
            </section>
          )}

          {tab === 'inputs' && (
            <section className="Record_Section">
              <Production_Lines
                kind="inputs"
                editable={editable}
                lines={values.inputs.map((line) => ({ id: line.itemId, amount: line.quantity }))}
                options={itemOptions.filter((option) => option.value !== values.outputItemId)}
                onChange={(lines) => set('inputs', lines.map((line) => ({ itemId: line.id, quantity: line.amount })))}
              />
            </section>
          )}

          {tab === 'machines' && (
            <section className="Record_Section">
              <Production_Lines
                kind="machines"
                editable={editable}
                lines={values.machines.map((line) => ({ id: line.assetId, amount: line.hours }))}
                options={options.assets.map((asset) => ({
                  value: asset.id,
                  label: asset.costPerHour === null ? asset.name : `${asset.name} · ${asset.costPerHour}/h`,
                }))}
                emptyOptions={!options.loading && options.assets.length === 0}
                onChange={(lines) => set('machines', lines.map((line) => ({ assetId: line.id, hours: line.amount })))}
              />
            </section>
          )}

          {tab === 'cost' && production && (
            <section className="Record_Section">
              <Production_Cost production={production} currency={currency} />
            </section>
          )}

          {!isNew && tab === 'general' && can('production.delete') && (
            <section className="Record_Section">
              <div className="Record_Danger">
                <div className="Record_Danger_Text">
                  <span className="Record_Danger_Title">{t('production.deleteTitle')}</span>
                  <span className="Field_Hint">{t('production.deleteHint')}</span>
                </div>
                <Simple_Button text={t('common.delete')} variant="Danger" small auto onClick={() => setConfirm('delete')} />
              </div>
            </section>
          )}
        </div>
      </form>

      {confirm === 'complete' && (
        <Confirm_Popover
          title={t('production.completeTitle')}
          subtitle={title}
          message={t('production.completeMessage')}
          confirmText={t('production.complete')}
          danger={false}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            // O que está no formulário grava-se antes de concluir
            if (!(await save())) return;
            if (await detail.complete()) setConfirm(null);
          }}
        />
      )}

      {confirm === 'cancel' && (
        <Confirm_Popover
          title={t('production.cancelTitle')}
          subtitle={title}
          message={t('production.cancelMessage')}
          confirmText={t('production.cancelProduction')}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            if (await detail.cancel()) setConfirm(null);
          }}
        />
      )}

      {confirm === 'delete' && (
        <Confirm_Popover
          title={t('production.deleteTitle')}
          message={t('production.deleteMessage', { name: title })}
          confirmText={t('common.delete')}
          onClose={() => setConfirm(null)}
          onConfirm={async () => {
            if (await detail.remove()) navigate(listPath);
          }}
        />
      )}
    </div>
  );
};

export default Company_Production;

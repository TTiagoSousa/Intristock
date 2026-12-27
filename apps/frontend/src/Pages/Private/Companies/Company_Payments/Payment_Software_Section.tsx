import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useCompany } from '../../../../Contexts/Company_Context';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import { SOFTWARE_PAYMENT_CATEGORIES, useSoftwareList } from '../../../../Hooks/Companies/useSoftware';
import type { CompanyPayment, CompanyPaymentUpdatePayload } from '../../../../Hooks/Companies/useCompanyPayments';

interface Payment_Software_Section_Props {
  companyId: string;
  payment: CompanyPayment;
  onUpdate: (payload: CompanyPaymentUpdatePayload) => Promise<boolean>;
}

/**
 * No detalhe de um pagamento: o software a que pertence e a categoria (módulo `software`), e
 * quem edita pagamentos muda-os ou tira-os ali. Sem o módulo ligado não aparece.
 */
const Payment_Software_Section = ({ companyId, payment, onUpdate }: Payment_Software_Section_Props) => {
  const { t } = useTranslation();
  const { company, activeModules, can } = useCompany();
  const softwareOn = activeModules.some((item) => item.module.name === 'software');
  const { data: softwareList } = useSoftwareList(softwareOn ? companyId : undefined);
  // Em edição: o que está escolhido; null = só a ver
  const [draft, setDraft] = useState<{ softwareId: string; softwareCategory: string } | null>(null);
  const [saving, setSaving] = useState(false);

  if (!softwareOn) return null;

  const current = softwareList?.find((item) => item.id === payment.softwareId) ?? payment.software ?? null;
  const canEdit = can('payments.edit');

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const saved = await onUpdate({
      softwareId: draft.softwareId || null,
      softwareCategory: draft.softwareId ? draft.softwareCategory || null : null,
    });
    setSaving(false);
    if (saved) setDraft(null);
  };

  return (
    <div className="Detail_Section">
      <span className="Detail_Section_Title">{t('software.paymentSoftware')}</span>

      {draft === null ? (
        <div className="Detail_Grid">
          <div className="Detail">
            <span className="Detail_Label">{t('software.paymentSoftware')}</span>
            <span className="Detail_Value">
              {current && company ? (
                <Link to={`/Companies/${company.slug}/software/${current.slug}`}>{current.name}</Link>
              ) : (
                t('software.paymentSoftwareNone')
              )}
            </span>
          </div>
          <div className="Detail">
            <span className="Detail_Label">{t('software.paymentCategory')}</span>
            <span className="Detail_Value">
              {payment.softwareCategory
                ? t(`software.category_${payment.softwareCategory}`)
                : t('software.paymentCategoryNone')}
            </span>
          </div>
          {canEdit && (
            <div className="Rate_Actions Full_Width">
              <Simple_Button
                text={current ? t('software.paymentSoftwareChange') : t('software.paymentSoftwareLink')}
                variant="Ghost"
                small
                auto
                onClick={() =>
                  setDraft({ softwareId: payment.softwareId ?? '', softwareCategory: payment.softwareCategory ?? '' })
                }
              />
            </div>
          )}
        </div>
      ) : (
        <div className="Detail_Grid">
          <div className="Form_Field">
            <label htmlFor="payment-details-software">{t('software.paymentSoftware')}</label>
            <Global_Dropdown
              id="payment-details-software"
              value={draft.softwareId}
              searchable
              onChange={(value) =>
                setDraft({ softwareId: String(value), softwareCategory: value ? draft.softwareCategory : '' })
              }
              options={[
                { value: '', label: t('software.paymentSoftwareNone') },
                ...(softwareList ?? []).map((item) => ({ value: item.id, label: item.name })),
              ]}
            />
          </div>
          <div className="Form_Field">
            <label htmlFor="payment-details-software-category">{t('software.paymentCategory')}</label>
            <Global_Dropdown
              id="payment-details-software-category"
              value={draft.softwareCategory}
              disabled={!draft.softwareId}
              onChange={(value) => setDraft({ ...draft, softwareCategory: String(value) })}
              options={[
                { value: '', label: t('software.paymentCategoryNone') },
                ...SOFTWARE_PAYMENT_CATEGORIES.map((value) => ({ value, label: t(`software.category_${value}`) })),
              ]}
            />
          </div>
          <div className="Rate_Actions Full_Width">
            <Simple_Button text={t('common.save')} small auto disabled={saving} onClick={() => void save()} />
            <Simple_Button
              text={t('common.cancel')}
              variant="Quiet"
              small
              auto
              disabled={saving}
              onClick={() => setDraft(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Payment_Software_Section;

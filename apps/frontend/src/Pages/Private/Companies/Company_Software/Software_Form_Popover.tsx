import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  SOFTWARE_KINDS,
  SOFTWARE_PRICING_MODELS,
  SOFTWARE_STATUSES,
  notifySoftwareChanged,
  softwareApi,
  useSoftwareLabels,
  useSoftwarePeople,
  type Software,
  type Software_Detail,
  type Software_Kind,
  type Software_Payload,
  type Software_Pricing_Model,
  type Software_Status,
} from '../../../../Hooks/Companies/useSoftware';
import Software_Color_Picker from './Software_Color_Picker';
import Software_Label_Picker from './Software_Label_Picker';
import Software_Tech_Input from './Software_Tech_Input';
import Software_Parts_Editor from './Software_Parts_Editor';
import { draftOf, saveParts, type Part_Draft } from './softwareParts';
import './Software_Form.scss';

const FORM_TABS = ['general', 'details', 'links', 'parts'] as const;
type Form_Tab = (typeof FORM_TABS)[number];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Software_Form_Popover_Props {
  companyId: string;
  companyName: string;
  // Sem ele, um software novo
  software?: Software_Detail['software'];
  onClose: () => void;
  // `partsError`: o software gravou-se, mas uma das partes não
  onSaved: (software: Software, partsError?: string) => void;
}

/**
 * Criar ou editar um software, por separadores: Geral (nome, frase, tipo, estado, preço, cor,
 * responsável, etiquetas), Detalhes (descrição, público, tecnologias, licença, versão, datas),
 * Links (site, documentação, email do suporte) e Partes (o site, as apps, o servidor…). Grava o
 * software e depois as partes.
 */
const Software_Form_Popover = ({ companyId, companyName, software, onClose, onSaved }: Software_Form_Popover_Props) => {
  const { t } = useTranslation();
  const labels = useSoftwareLabels(companyId);
  const people = useSoftwarePeople(companyId);
  const [tab, setTab] = useState<Form_Tab>('general');
  const [name, setName] = useState(software?.name ?? '');
  const [tagline, setTagline] = useState(software?.tagline ?? '');
  const [kind, setKind] = useState<Software_Kind>(software?.kind ?? 'web');
  const [status, setStatus] = useState<Software_Status>(software?.status ?? 'idea');
  const [pricingModel, setPricingModel] = useState<Software_Pricing_Model | ''>(software?.pricingModel ?? '');
  const [color, setColor] = useState(software?.color ?? 0);
  const [ownerId, setOwnerId] = useState(software?.ownerId ?? '');
  const [labelIds, setLabelIds] = useState<string[]>(software?.labels.map((label) => label.id) ?? []);
  const [description, setDescription] = useState(software?.description ?? '');
  const [audience, setAudience] = useState(software?.audience ?? '');
  const [techStack, setTechStack] = useState<string[]>(software?.techStack ?? []);
  const [license, setLicense] = useState(software?.license ?? '');
  const [currentVersion, setCurrentVersion] = useState(software?.currentVersion ?? '');
  const [startedAt, setStartedAt] = useState(software?.startedAt?.slice(0, 10) ?? '');
  const [launchedAt, setLaunchedAt] = useState(software?.launchedAt?.slice(0, 10) ?? '');
  const [website, setWebsite] = useState(software?.website ?? '');
  const [docsUrl, setDocsUrl] = useState(software?.docsUrl ?? '');
  const [supportEmail, setSupportEmail] = useState(software?.supportEmail ?? '');
  const [parts, setParts] = useState<Part_Draft[]>(() => (software?.components ?? []).map(draftOf));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // O responsável que já lá estava conta, mesmo que tenha saído da empresa
  const personOptions = [
    ...(people.data ?? []).map((person) => ({
      value: person.id,
      label: person.isOwner ? `${person.fullName} · ${t('software.ownerCompany')}` : person.fullName,
    })),
    ...(software?.owner && !(people.data ?? []).some((person) => person.id === software.owner?.id)
      ? [{ value: software.owner.id, label: software.owner.fullName }]
      : []),
  ];

  const fail = (message: string, where: Form_Tab) => {
    setError(message);
    setTab(where);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) return fail(t('software.nameRequired'), 'general');
    if (supportEmail.trim() && !EMAIL.test(supportEmail.trim())) return fail(t('software.emailInvalid'), 'links');
    if (parts.some((part) => !part.name.trim())) return fail(t('software.partNameRequired'), 'parts');
    setSaving(true);
    setError(null);
    const body: Software_Payload = {
      name: name.trim(),
      tagline: tagline.trim() || null,
      kind,
      status,
      pricingModel: pricingModel || null,
      color,
      ownerId: ownerId || null,
      labelIds,
      description: description.trim(),
      audience: audience.trim() || null,
      techStack,
      license: license.trim() || null,
      currentVersion: currentVersion.trim() || null,
      startedAt: startedAt || null,
      launchedAt: launchedAt || null,
      website: website.trim() || null,
      docsUrl: docsUrl.trim() || null,
      supportEmail: supportEmail.trim() || null,
    };
    let saved: Software;
    try {
      saved = software
        ? await softwareApi.update(companyId, software.id, body)
        : await softwareApi.create(companyId, body);
    } catch (reason) {
      setError(getErrorMessage(reason));
      setSaving(false);
      return;
    }

    let partsError: string | undefined;
    try {
      await saveParts(software?.components ?? [], parts, {
        create: (payload) => softwareApi.createComponent(companyId, saved.id, payload),
        update: (id, payload) => softwareApi.updateComponent(companyId, saved.id, id, payload),
        remove: (id) => softwareApi.deleteComponent(companyId, saved.id, id),
        reorder: (ids) => softwareApi.reorderComponents(companyId, saved.id, ids),
      });
    } catch (reason) {
      partsError = getErrorMessage(reason);
    }
    notifySoftwareChanged();
    onSaved(saved, partsError);
  };

  return (
    <Popover_Shell onClose={onClose} as="form" className="Wide" confirmDiscard onSubmit={handleSubmit}>
      <div className="Popover_Header">
        <div className="Popover_Header_Text">
          <span className="Popover_Title">{software ? t('software.editTitle') : t('software.createTitle')}</span>
          <span className="Popover_Subtitle">{companyName}</span>
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>

      <div className="Software_Form_Tabs">
        <div className="Tabs" role="tablist">
          {FORM_TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className={tab === value ? 'Active' : ''}
              onClick={() => setTab(value)}
            >
              {t(`software.formTab_${value}`)}
              {value === 'parts' && parts.length > 0 && <span className="Software_Form_Tab_Count">{parts.length}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="Popover_Body Software_Form_Body">
        {tab === 'general' && (
          <div className="Software_Form_Grid">
            <div className="Form_Field Full_Width">
              <label htmlFor="software-name">{t('software.name')} *</label>
              <Global_Input
                id="software-name"
                value={name}
                maxLength={120}
                placeholder={t('software.namePlaceholder')}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="Form_Field Full_Width">
              <label htmlFor="software-tagline">{t('software.tagline')}</label>
              <Global_Input
                id="software-tagline"
                value={tagline}
                maxLength={160}
                placeholder={t('software.taglinePlaceholder')}
                onChange={(event) => setTagline(event.target.value)}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-kind">{t('software.kind')} *</label>
              <Global_Dropdown
                id="software-kind"
                value={kind}
                onChange={(value) => setKind(value as Software_Kind)}
                options={SOFTWARE_KINDS.map((value) => ({ value, label: t(`software.kind_${value}`) }))}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-status">{t('software.status')}</label>
              <Global_Dropdown
                id="software-status"
                value={status}
                onChange={(value) => setStatus(value as Software_Status)}
                options={SOFTWARE_STATUSES.map((value) => ({ value, label: t(`software.status_${value}`) }))}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-pricing">{t('software.pricingModel')}</label>
              <Global_Dropdown
                id="software-pricing"
                value={pricingModel}
                onChange={(value) => setPricingModel(value as Software_Pricing_Model | '')}
                options={[
                  { value: '', label: t('software.pricingNone') },
                  ...SOFTWARE_PRICING_MODELS.map((value) => ({ value, label: t(`software.pricing_${value}`) })),
                ]}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-owner">{t('software.owner')}</label>
              <Global_Dropdown
                id="software-owner"
                value={ownerId}
                searchable
                onChange={(value) => setOwnerId(String(value))}
                options={[{ value: '', label: t('software.ownerNone') }, ...personOptions]}
              />
            </div>
            <div className="Form_Field Full_Width">
              <span className="Software_Field_Label">{t('software.color')}</span>
              <Software_Color_Picker value={color} onChange={setColor} ariaLabel={t('software.color')} />
            </div>
            <div className="Form_Field Full_Width">
              <span className="Software_Field_Label">{t('software.labels')}</span>
              <Software_Label_Picker
                companyId={companyId}
                labels={(labels.data ?? []).map(({ id, name: labelName, color: labelColor }) => ({
                  id,
                  name: labelName,
                  color: labelColor,
                }))}
                selected={labelIds}
                onChange={setLabelIds}
              />
            </div>
          </div>
        )}

        {tab === 'details' && (
          <div className="Software_Form_Grid">
            <div className="Form_Field Full_Width">
              <label htmlFor="software-description">{t('software.description')}</label>
              <textarea
                id="software-description"
                className="Form_Textarea"
                value={description}
                maxLength={5000}
                rows={4}
                placeholder={t('software.descriptionPlaceholder')}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>
            <div className="Form_Field Full_Width">
              <label htmlFor="software-audience">{t('software.audience')}</label>
              <Global_Input
                id="software-audience"
                value={audience}
                maxLength={300}
                placeholder={t('software.audiencePlaceholder')}
                onChange={(event) => setAudience(event.target.value)}
              />
            </div>
            <div className="Form_Field Full_Width">
              <label htmlFor="software-tech">{t('software.techStack')}</label>
              <Software_Tech_Input id="software-tech" value={techStack} onChange={setTechStack} />
              <span className="Field_Hint">{t('software.techHint')}</span>
            </div>
            <div className="Form_Field">
              <label htmlFor="software-license">{t('software.license')}</label>
              <Global_Input
                id="software-license"
                value={license}
                maxLength={80}
                placeholder={t('software.licensePlaceholder')}
                onChange={(event) => setLicense(event.target.value)}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-version">{t('software.currentVersion')}</label>
              <Global_Input
                id="software-version"
                value={currentVersion}
                maxLength={40}
                placeholder="1.0.0"
                onChange={(event) => setCurrentVersion(event.target.value)}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-started">{t('software.startedAt')}</label>
              <Global_Input
                id="software-started"
                type="date"
                value={startedAt}
                onChange={(event) => setStartedAt(event.target.value)}
              />
            </div>
            <div className="Form_Field">
              <label htmlFor="software-launched">{t('software.launchedAt')}</label>
              <Global_Input
                id="software-launched"
                type="date"
                value={launchedAt}
                onChange={(event) => setLaunchedAt(event.target.value)}
              />
              <span className="Field_Hint">{t('software.launchedHint')}</span>
            </div>
          </div>
        )}

        {tab === 'links' && (
          <div className="Software_Form_Grid">
            <div className="Form_Field Full_Width">
              <label htmlFor="software-website">{t('software.website')}</label>
              <Global_Input
                id="software-website"
                type="url"
                value={website}
                maxLength={300}
                placeholder={t('software.websitePlaceholder')}
                onChange={(event) => setWebsite(event.target.value)}
              />
              <span className="Field_Hint">{t('software.websiteHint')}</span>
            </div>
            <div className="Form_Field Full_Width">
              <label htmlFor="software-docs">{t('software.docsUrl')}</label>
              <Global_Input
                id="software-docs"
                type="url"
                value={docsUrl}
                maxLength={300}
                placeholder="https://docs…"
                onChange={(event) => setDocsUrl(event.target.value)}
              />
            </div>
            <div className="Form_Field Full_Width">
              <label htmlFor="software-support">{t('software.supportEmail')}</label>
              <Global_Input
                id="software-support"
                type="email"
                value={supportEmail}
                maxLength={200}
                placeholder={t('software.supportEmailPlaceholder')}
                onChange={(event) => setSupportEmail(event.target.value)}
              />
            </div>
          </div>
        )}

        {tab === 'parts' && <Software_Parts_Editor parts={parts} onChange={setParts} />}

        {error && <span className="Field_Hint Software_Error">{error}</span>}
      </div>

      <div className="Popover_Footer">
        <div className="Form_Action">
          <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Ghost" />
        </div>
        <div className="Form_Action">
          <Simple_Button type="submit" text={t('common.save')} disabled={saving} />
        </div>
      </div>
    </Popover_Shell>
  );
};

export default Software_Form_Popover;

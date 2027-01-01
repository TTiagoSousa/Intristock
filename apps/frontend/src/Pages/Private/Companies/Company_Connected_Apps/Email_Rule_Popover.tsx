import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { localeOf } from '../../../../utils/locale';
import { getErrorMessage } from '../../../../Hooks/useAsyncRequest';
import {
  ARCHIVE_MINUTES,
  emptyEmailRule,
  googleApi,
  type Email_Rule,
  type Email_Rule_Input,
  type Email_Rule_Preview,
} from '../../../../Hooks/Companies/useGoogle';
import Popover_Shell from '../../../../Components/Popover_Shell/Popover_Shell';
import Simple_Button from '../../../../Components/Buttons/Simple_Button/Simple_Button';
import Global_Input from '../../../../Components/Inputs/Global_Input/Global_Input';
import Global_Dropdown from '../../../../Components/Inputs/Global_Dropdown/Global_Dropdown';
import Chips_Input from './Chips_Input';
import { ruleSummary } from './ruleSummary';

type Archive_When = 'now' | `m${number}` | 'days';

const archiveWhenOf = (rule: Email_Rule_Input): Archive_When =>
  rule.removeFromInboxAfterMinutes != null
    ? `m${rule.removeFromInboxAfterMinutes}`
    : rule.removeFromInboxAfterDays != null
      ? 'days'
      : 'now';

const toInput = (rule: Email_Rule | null): Email_Rule_Input => {
  if (!rule) return emptyEmailRule();
  const input: Partial<Email_Rule> = { ...rule };
  for (const key of ['id', 'connectionId', 'order', 'createdAt', 'updatedAt'] as const) delete input[key];
  return input as Email_Rule_Input;
};

/** Um nº de dias de um campo (vazio = nulo). */
const daysOf = (value: string) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 3650) : null;
};

/**
 * Criar ou mudar uma regra do Gmail, como no MyHomeLab: o nome no topo e três colunas —
 * quando (as condições), o que faz (a caixa de entrada e as marcas) e as etiquetas, com o
 * resumo da regra numa frase e o resultado do «Testar» (os emails dos últimos 90 dias que
 * ela apanharia, sem mudar nada). O «Testar» fica no rodapé, ao lado do guardar.
 */
const Email_Rule_Popover = ({
  companyId,
  connectionId,
  rule,
  onClose,
  onSaved,
}: {
  companyId: string;
  connectionId: string;
  rule: Email_Rule | null;
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const id = useId();
  const initial = toInput(rule);
  const [form, setForm] = useState<Email_Rule_Input>(initial);
  const [archiveWhen, setArchiveWhen] = useState<Archive_When>(archiveWhenOf(initial));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<Email_Rule_Preview | null>(null);
  const [testing, setTesting] = useState(false);
  const dirty = JSON.stringify(form) !== JSON.stringify(initial);
  const set = <K extends keyof Email_Rule_Input>(key: K, value: Email_Rule_Input[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
    setPreview(null);
  };

  // O que se grava: o arquivar escolhido em minutos, dias ou já
  const payload = (): Email_Rule_Input => ({
    ...form,
    removeFromInboxAfterMinutes:
      form.removeFromInbox && archiveWhen.startsWith('m') ? Number(archiveWhen.slice(1)) : null,
    removeFromInboxAfterDays:
      form.removeFromInbox && archiveWhen === 'days' ? (form.removeFromInboxAfterDays ?? 1) : null,
    labelPaths: form.labelPaths.filter((entry) => entry.path.trim()),
  });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      if (rule) await googleApi.updateRule(companyId, connectionId, rule.id, payload());
      else await googleApi.createRule(companyId, connectionId, payload());
      onSaved();
    } catch (reason) {
      setError(getErrorMessage(reason));
      setBusy(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setError(null);
    try {
      setPreview(await googleApi.previewRule(companyId, connectionId, payload()));
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setTesting(false);
    }
  };

  const r = (name: string, options?: Record<string, unknown>) => t(`connectedApps.rules.${name}`, options);

  const check = (key: keyof Email_Rule_Input, label: string, disabled = false, hint?: string) => (
    <label className={`Rule_Check${disabled ? ' Disabled' : ''}`}>
      <span>
        {label}
        {hint && <span className="Field_Hint">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={form[key] === true}
        disabled={disabled}
        onChange={(event) => set(key, event.target.checked as never)}
      />
    </label>
  );

  const pills = <V extends string>(
    label: string,
    value: V,
    options: { value: V; label: string }[],
    onPick: (value: V) => void,
  ) => (
    <div className="Rule_Field">
      <span className="Rule_Field_Label" id={`${id}-${label}`}>
        {label}
      </span>
      <div className="Rule_Pills Fill" role="radiogroup" aria-labelledby={`${id}-${label}`}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={value === option.value}
            className={value === option.value ? 'Active' : ''}
            onClick={() => onPick(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );

  const dropdown = <V extends string>(
    key: string,
    label: string,
    value: V,
    options: { value: V; label: string }[],
    onPick: (value: V) => void,
    disabled = false,
  ) => (
    <div className="Rule_Field">
      <label className="Rule_Field_Label" htmlFor={`${id}-${key}`}>
        {label}
      </label>
      <Global_Dropdown
        id={`${id}-${key}`}
        value={value}
        options={options}
        onChange={(picked) => onPick(String(picked) as V)}
        searchable={false}
        disabled={disabled}
      />
    </div>
  );

  const field = (key: string, label: string, children: ReactNode, hint?: string) => (
    <div className="Rule_Field">
      <label className="Rule_Field_Label" htmlFor={`${id}-${key}`}>
        {label}
      </label>
      {children}
      {hint && <span className="Field_Hint">{hint}</span>}
    </div>
  );

  const days = (
    key: 'removeFromInboxAfterDays' | 'starredExpiresAfterDays' | 'importantExpiresAfterDays',
    disabled = false,
    placeholder?: string,
  ) => (
    <Global_Input
      id={`${id}-${key}`}
      type="number"
      value={form[key] == null ? '' : String(form[key])}
      placeholder={placeholder}
      disabled={disabled}
      onChange={(event) => set(key, daysOf(event.target.value))}
    />
  );

  const action: 'both' | 'archive' | 'read' | 'none' =
    form.removeFromInbox && form.markAsReadOnRemove
      ? 'both'
      : form.removeFromInbox
        ? 'archive'
        : form.markAsRead
          ? 'read'
          : 'none';
  const pickAction = (value: typeof action) => {
    setForm((current) => ({
      ...current,
      removeFromInbox: value === 'both' || value === 'archive',
      markAsReadOnRemove: value === 'both',
      markAsRead: value === 'read',
    }));
    setPreview(null);
  };
  const archiving = form.removeFromInbox;
  const setPath = (index: number, changes: Partial<Email_Rule_Input['labelPaths'][number]>) =>
    set(
      'labelPaths',
      form.labelPaths.map((item, at) => (at === index ? { ...item, ...changes } : item)),
    );

  return (
    <Popover_Shell onClose={onClose} className="Rule_Popover" dirty={dirty} confirmDiscard>
      <div className="Popover_Header Rule_Popover_Head">
        <span className="Popover_Title">{rule ? r('editTitle') : r('newTitle')}</span>
        <div className="Rule_Popover_Name">
          <Global_Input
            id={`${id}-name`}
            ariaLabel={r('name')}
            value={form.name}
            maxLength={80}
            placeholder={r('nameHint')}
            onChange={(event) => set('name', event.target.value)}
          />
        </div>
        <button type="button" className="Popover_Close" onClick={onClose} aria-label={t('common.cancel')}>
          ×
        </button>
      </div>
      <div className="Popover_Body Rule_Popover_Body">
        <div className="Rule_Columns">
          <section className="Rule_Column">
            <h3 className="Rule_Section">{r('when')}</h3>
            {field(
              'from',
              r('from'),
              <Chips_Input
                id={`${id}-from`}
                values={form.fromContains}
                onChange={(values) => set('fromContains', values)}
                placeholder="loja@exemplo.pt"
              />,
              r('chipsHint'),
            )}
            {field(
              'subject',
              r('subject'),
              <Chips_Input
                id={`${id}-subject`}
                values={form.subjectContains}
                onChange={(values) => set('subjectContains', values)}
              />,
            )}
            {field(
              'keywords',
              r('keywords'),
              <Chips_Input
                id={`${id}-keywords`}
                values={form.keywords}
                onChange={(values) => set('keywords', values)}
              />,
              r('keywordsHint'),
            )}
            {field(
              'exclude',
              r('exclude'),
              <Chips_Input
                id={`${id}-exclude`}
                values={form.excludeKeywords}
                onChange={(values) => set('excludeKeywords', values)}
              />,
            )}
            <div className="Rule_Form_Row">
              {pills(
                r('attachment'),
                form.hasAttachment === null ? 'any' : form.hasAttachment ? 'yes' : 'no',
                [
                  { value: 'any', label: r('any') },
                  { value: 'yes', label: r('yes') },
                  { value: 'no', label: r('no') },
                ],
                (value) => set('hasAttachment', value === 'any' ? null : value === 'yes'),
              )}
              {dropdown(
                'mailKind',
                r('mailKind'),
                form.mailKind,
                (['any', 'direct', 'bulk'] as const).map((value) => ({ value, label: r(`mailKind_${value}`) })),
                (value) => set('mailKind', value),
              )}
            </div>
            <span className="Field_Hint">{r('mailKindHint')}</span>
            <div className="Rule_Form_Row">
              {dropdown(
                'logic',
                r('logic'),
                form.conditionLogic,
                (['all', 'any'] as const).map((value) => ({ value, label: r(`logic_${value}`) })),
                (value) => set('conditionLogic', value),
              )}
              {dropdown(
                'match',
                r('matchType'),
                form.matchType,
                (['contains', 'exact', 'regex'] as const).map((value) => ({ value, label: r(`match_${value}`) })),
                (value) => set('matchType', value),
              )}
            </div>
          </section>

          <section className="Rule_Column">
            <h3 className="Rule_Section">{r('does')}</h3>
            <div className="Rule_Pills Grid" role="radiogroup" aria-label={r('inboxAction')}>
              {(['both', 'archive', 'read', 'none'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={action === value}
                  className={action === value ? 'Active' : ''}
                  onClick={() => pickAction(value)}
                >
                  <span className="Rule_Pills_Check" aria-hidden="true">
                    {action === value ? '✓' : ''}
                  </span>
                  {r(`action_${value}`)}
                </button>
              ))}
            </div>

            <h4 className="Rule_Subsection">{r('inboxAction')}</h4>
            <div className="Rule_Form_Row">
              {dropdown(
                'archiveWhen',
                r('archiveWhen'),
                archiveWhen,
                [
                  { value: 'now' as Archive_When, label: r('archiveNow') },
                  ...ARCHIVE_MINUTES.map((minutes) => ({
                    value: `m${minutes}` as Archive_When,
                    label: r('archiveAfterTime', { time: minutes < 60 ? `${minutes} min` : `${minutes / 60} h` }),
                  })),
                  { value: 'days' as Archive_When, label: r('archiveDays') },
                ],
                (value) => {
                  setArchiveWhen(value);
                  setPreview(null);
                },
                !archiving,
              )}
              {field(
                'removeFromInboxAfterDays',
                r('daysAfter'),
                days('removeFromInboxAfterDays', !archiving || archiveWhen !== 'days', '1'),
              )}
            </div>
            <div className="Rule_Checks">{check('removeOnlyIfRead', r('onlyIfRead'), !archiving)}</div>

            <h4 className="Rule_Subsection">{r('marks')}</h4>
            <div className="Rule_Checks">
              {check('markAsImportant', r('important'))}
              {check('markAsStarred', r('starred'))}
              {check('stopProcessing', r('stop'), false, r('stopHint'))}
            </div>
            <div className="Rule_Form_Row">
              {field('starredExpiresAfterDays', r('starExpires'), days('starredExpiresAfterDays', false, r('never')))}
              {field(
                'importantExpiresAfterDays',
                r('importantExpires'),
                days('importantExpiresAfterDays', false, r('never')),
              )}
            </div>
            <div className="Rule_Checks">{check('importantExpiresOnStar', r('importantOnStar'))}</div>
          </section>

          <section className="Rule_Column">
            <h3 className="Rule_Section">{r('labels')}</h3>
            <div className="Rule_Paths">
              {form.labelPaths.map((entry, index) => (
                <div key={index} className="Rule_Path">
                  <Global_Input
                    id={`${id}-path-${index}`}
                    ariaLabel={r('labels')}
                    value={entry.path}
                    maxLength={150}
                    placeholder="Bancos/Revolut"
                    onChange={(event) => setPath(index, { path: event.target.value })}
                  />
                  <button
                    type="button"
                    className="Rule_Path_Remove"
                    onClick={() =>
                      set(
                        'labelPaths',
                        form.labelPaths.filter((_, at) => at !== index),
                      )
                    }
                    aria-label={r('removePath')}
                  >
                    ×
                  </button>
                  <div className="Rule_Path_Mode">
                    <Global_Dropdown
                      value={entry.labelMode}
                      options={(['all_levels', 'last_only'] as const).map((value) => ({
                        value,
                        label: r(`labelMode_${value}`),
                      }))}
                      onChange={(value) => setPath(index, { labelMode: String(value) as typeof entry.labelMode })}
                      searchable={false}
                    />
                  </div>
                </div>
              ))}
              {form.labelPaths.length < 10 && (
                <button
                  type="button"
                  className="Rule_Path_Add"
                  onClick={() => set('labelPaths', [...form.labelPaths, { path: '', labelMode: 'all_levels' }])}
                >
                  {r('addPath')}
                </button>
              )}
            </div>
            <span className="Field_Hint">{r('pathsHint')}</span>

            <h3 className="Rule_Section">{r('check')}</h3>
            <p className="Rule_Summary">
              <span>{r('summary.title')}</span>
              {ruleSummary(payload(), t)}
            </p>
            {!preview ? (
              <p className="Rule_Preview Idle">{r('testHint')}</p>
            ) : (
              <div className="Rule_Preview">
                <span className="Rule_Preview_Count">
                  {preview.count === 0
                    ? r('previewNone')
                    : r(preview.capped ? 'previewCapped' : 'previewCount', { count: preview.count })}
                </span>
                {preview.samples.map((sample) => (
                  <div key={sample.id} className="Rule_Preview_Sample">
                    <span className="Rule_Preview_Subject">{sample.from}</span>
                    <span className="Field_Hint">
                      {sample.subject || r('noSubject')}
                      {sample.receivedAt ? ` · ${new Date(sample.receivedAt).toLocaleDateString(locale)}` : ''}
                    </span>
                  </div>
                ))}
                <code className="Rule_Preview_Query">{preview.query}</code>
              </div>
            )}
          </section>
        </div>
        {error && <span className="Field_Hint Connected_Apps_Error">{error}</span>}
      </div>
      <div className="Popover_Footer Rule_Popover_Foot">
        <Simple_Button
          text={testing ? r('testing') : r('test')}
          onClick={() => void test()}
          disabled={testing}
          variant="Ghost"
          auto
        />
        <span className="Rule_Popover_Spacer" />
        <Simple_Button text={t('common.cancel')} onClick={onClose} variant="Quiet" auto />
        <Simple_Button text={t('common.save')} onClick={() => void save()} disabled={busy} auto />
      </div>
    </Popover_Shell>
  );
};

export default Email_Rule_Popover;
